"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, CalendarClock, CreditCard, FileText, Repeat } from "lucide-react";
import { useState } from "react";
import { Button } from "../ui/button";
import { Input, Select } from "../ui/field";
import { Segmented } from "../ui/misc";
import { Modal } from "../ui/modal";
import { MoneyInput } from "../ui/money-input";
import { useToast } from "../ui/toast";
import { noonIso } from "../finance/transaction-form";
import { billsApi, type AmountKind, type Frequency } from "@/lib/api/bills";
import { financeApi } from "@/lib/api/finance";
import { errorMessage } from "@/lib/api/http";
import type { PaymentMethod, TransactionType } from "@/lib/api/types";
import { useOnChange } from "@/lib/hooks";
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, MAX_CENTS, PAYMENT, parseMoney, TOO_HIGH } from "@/lib/labels";
import { nthOccurrence } from "@/lib/recurrence";
import { cn, formatCurrency, formatDate, toDateInput } from "@/lib/utils";

type Kind = "single" | "recurring" | "installments";

/** Modelos rápidos de recorrência; sem "frequency" = todo mês. */
const TEMPLATES: Record<TransactionType, { label: string; description: string; category: string; amountKind: AmountKind; frequency?: Frequency }[]> = {
  expense: [
    { label: "Salário", description: "Salário de ", category: "Salários", amountKind: "fixed" },
    { label: "Aluguel", description: "Aluguel", category: "Aluguel", amountKind: "fixed" },
    { label: "Conta de luz", description: "Conta de luz", category: "Contas", amountKind: "variable" },
    { label: "Água", description: "Conta de água", category: "Contas", amountKind: "variable" },
    { label: "Internet", description: "Internet", category: "Contas", amountKind: "fixed" },
    { label: "Contador", description: "Contador", category: "Impostos", amountKind: "fixed" },
    // IPTU: cota única anual; o valor muda a cada ano (reajuste da prefeitura).
    { label: "IPTU", description: "IPTU", category: "Impostos", amountKind: "variable", frequency: "yearly" },
    { label: "Sistema / assinatura", description: "Assinatura ", category: "Outros", amountKind: "fixed" },
  ],
  income: [
    { label: "Aluguel de cadeira", description: "Aluguel de cadeira", category: "Outros", amountKind: "fixed" },
    { label: "Pacote mensal", description: "Pacote mensal de ", category: "Pacotes", amountKind: "fixed" },
  ],
};

const KINDS: { value: Kind; icon: React.ElementType; title: (t: TransactionType) => string; hint: (t: TransactionType) => string }[] = [
  { value: "single", icon: FileText, title: (t) => (t === "expense" ? "Conta única" : "Valor único"), hint: (t) => (t === "expense" ? "Um boleto ou compra que vence numa data." : "Um valor que alguém vai te pagar numa data.") },
  { value: "recurring", icon: Repeat, title: () => "Recorrente", hint: (t) => (t === "expense" ? "Todo mês ou todo ano: salário, aluguel, luz, internet…" : "Entra todo mês: aluguel de cadeira, mensalidade…") },
  { value: "installments", icon: CreditCard, title: () => "Parcelada", hint: (t) => (t === "expense" ? "Compra em parcelas: equipamento, móveis, reforma…" : "Venda ou pacote recebido em parcelas.") },
];

const blank = (type: TransactionType) => ({
  description: "",
  category: (type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES)[0],
  paymentMethod: "pix" as PaymentMethod,
  amount: "",
  date: toDateInput(new Date()),
  paid: false,
  frequency: "monthly" as Frequency,
  amountKind: "fixed" as AmountKind,
  ends: "never" as "never" | "date",
  endDate: "",
  installments: "10",
  amountMode: "total" as "total" | "each",
});

export function NewBillModal({ type, open, onClose, onSaved }: { type: TransactionType; open: boolean; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [kind, setKind] = useState<Kind | null>(null);
  const [f, setF] = useState(() => blank(type));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const expense = type === "expense";

  useOnChange(open, (o) => {
    if (!o) return;
    setKind(null);
    setF(blank(type));
    setErrors({});
  });

  const cats = expense ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
  const cents = parseMoney(f.amount);
  const n = Math.floor(Number(f.installments));
  const each = kind === "installments" && f.amountMode === "total" && n > 0 ? Math.round(cents / n) : cents;
  const set = (patch: Partial<typeof f>) => setF((p) => ({ ...p, ...patch }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (f.description.trim().length < 2) errs.description = "Dê um nome para a conta.";
    if (!Number.isFinite(cents) || cents <= 0) errs.amount = "Digite um valor maior que zero.";
    else if (each > MAX_CENTS) errs.amount = TOO_HIGH;
    if (!f.date) errs.date = "Escolha a data.";
    if (kind === "installments" && !(n >= 2 && n <= 600)) errs.installments = "De 2 a 600 parcelas.";
    if (kind === "recurring" && f.ends === "date" && (!f.endDate || f.endDate < f.date)) errs.endDate = "Data final depois do primeiro vencimento.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      const common = { type, description: f.description.trim(), category: f.category, paymentMethod: f.paymentMethod };
      if (kind === "single") {
        await financeApi.create({ ...common, amountCents: cents, date: noonIso(f.date), paid: f.paid });
        toast({ kind: "success", title: expense ? "Conta cadastrada" : "Valor a receber cadastrado", description: `${formatCurrency(cents)} · ${formatDate(noonIso(f.date))}` });
      } else if (kind === "recurring") {
        await billsApi.createRule({ ...common, frequency: f.frequency, amountKind: f.amountKind, startDate: f.date, endDate: f.ends === "date" ? f.endDate : null, installments: null, amountCents: cents });
        toast({ kind: "success", title: "Conta recorrente criada", description: `${formatCurrency(cents)} ${f.frequency === "monthly" ? "por mês" : "por ano"}${f.amountKind === "variable" ? " (estimativa)" : ""}` });
      } else {
        await billsApi.createRule({ ...common, frequency: "monthly", amountKind: "fixed", startDate: f.date, endDate: null, installments: n, amountCents: each });
        toast({ kind: "success", title: "Compra parcelada cadastrada", description: `${n}x de ${formatCurrency(each)}` });
      }
      onSaved();
      onClose();
    } catch (err) {
      toast({ kind: "error", title: "Não foi possível salvar", description: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  const last = kind === "installments" && n >= 2 && f.date ? nthOccurrence(f.date, "monthly", n - 1) : null;
  const monthYear = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("pt-BR", { month: "short", year: "numeric" }).replace(".", "");

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={kind ? `${KINDS.find((k) => k.value === kind)!.title(type)}` : expense ? "Nova conta a pagar" : "Novo valor a receber"}
      description={kind ? KINDS.find((k) => k.value === kind)!.hint(type) : "Que tipo de conta é?"}
      icon={<CalendarClock className="h-5 w-5" />}
      footer={
        kind && (
          <>
            <Button variant="ghost" onClick={() => setKind(null)} className="mr-auto"><ArrowLeft className="h-4 w-4" /> Voltar</Button>
            <Button variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="submit" form="bill-form" loading={saving}>Salvar</Button>
          </>
        )
      }
    >
      <AnimatePresence mode="wait" initial={false}>
        {!kind ? (
          <motion.div key="kinds" initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} className="grid gap-3 sm:grid-cols-3">
            {KINDS.map((k) => (
              <button key={k.value} type="button" onClick={() => setKind(k.value)} className="group flex flex-col items-start justify-start rounded-2xl border border-stone-200 p-4 text-left transition hover:-translate-y-0.5 hover:border-brand-300 hover:bg-brand-50/40 hover:shadow-sm">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700 group-hover:bg-white"><k.icon className="h-5 w-5" /></div>
                <p className="mt-3 font-semibold text-stone-900">{k.title(type)}</p>
                <p className="mt-1 text-sm leading-snug text-stone-500">{k.hint(type)}</p>
              </button>
            ))}
          </motion.div>
        ) : (
          <motion.form key="form" id="bill-form" onSubmit={submit} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 12 }} className="space-y-4">
            {kind === "recurring" && TEMPLATES[type].length > 0 && (
              <div>
                <p className="mb-2 text-sm font-medium text-stone-700">Modelos rápidos</p>
                <div className="flex flex-wrap gap-1.5">
                  {TEMPLATES[type].map((t) => (
                    <button key={t.label} type="button" onClick={() => set({ description: t.description, category: t.category, amountKind: t.amountKind, frequency: t.frequency ?? "monthly" })} className={cn("rounded-full border px-3 py-1 text-sm transition", f.description === t.description ? "border-brand-300 bg-brand-50 text-brand-800" : "border-stone-200 text-stone-600 hover:bg-stone-50")}>
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <Input label="Descrição" placeholder={kind === "installments" ? "Ex.: Secador profissional" : kind === "recurring" ? "Ex.: Salário da Ana" : "Ex.: Boleto do fornecedor"} value={f.description} onChange={(e) => set({ description: e.target.value })} error={errors.description} autoFocus />

            {kind === "recurring" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="mb-1.5 text-sm font-medium text-stone-700">Repete</p>
                  <Segmented id="freq" className="w-full [&>button]:flex-1 [&>button]:justify-center" value={f.frequency} onChange={(v) => set({ frequency: v })} options={[{ value: "monthly", label: "Todo mês" }, { value: "yearly", label: "Todo ano" }]} />
                </div>
                <div>
                  <p className="mb-1.5 text-sm font-medium text-stone-700">O valor</p>
                  <Segmented id="kind" className="w-full [&>button]:flex-1 [&>button]:justify-center" value={f.amountKind} onChange={(v) => set({ amountKind: v })} options={[{ value: "fixed", label: "É sempre igual" }, { value: "variable", label: "Muda a cada vez" }]} />
                </div>
              </div>
            )}

            {kind === "installments" && (
              <div>
                <p className="mb-1.5 text-sm font-medium text-stone-700">Você sabe</p>
                <Segmented id="amode" className="w-full [&>button]:flex-1 [&>button]:justify-center" value={f.amountMode} onChange={(v) => set({ amountMode: v })} options={[{ value: "total", label: "O valor total" }, { value: "each", label: "O valor da parcela" }]} />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <MoneyInput
                label={kind === "installments" ? (f.amountMode === "total" ? "Valor total" : "Valor da parcela") : kind === "recurring" && f.amountKind === "variable" ? "Valor estimado" : "Valor"}
                hint={kind === "recurring" && f.amountKind === "variable" ? "Você confirma o valor real na hora de pagar." : undefined}
                value={f.amount}
                onChange={(e) => set({ amount: e.target.value })}
                error={errors.amount}
              />
              {kind === "installments" ? (
                <Input label="Parcelas" type="number" min={2} max={600} value={f.installments} onChange={(e) => set({ installments: e.target.value })} error={errors.installments} />
              ) : (
                <Input label={kind === "recurring" ? "Primeiro vencimento" : "Vencimento"} type="date" value={f.date} onChange={(e) => set({ date: e.target.value })} error={errors.date} />
              )}
            </div>

            {kind === "installments" && (
              <Input label="Vencimento da 1ª parcela" type="date" value={f.date} onChange={(e) => set({ date: e.target.value })} error={errors.date} hint="As próximas vencem no mesmo dia dos meses seguintes." />
            )}

            {kind === "installments" && n >= 2 && Number.isFinite(cents) && cents > 0 && last && (
              <div className="rounded-xl bg-brand-50/60 px-4 py-3 text-sm text-brand-900">
                <strong>{n}x de {formatCurrency(each)}</strong> · de {monthYear(f.date)} a {monthYear(last)} · total {formatCurrency(each * n)}
                {f.amountMode === "total" && each * n !== cents && <span className="block text-xs text-brand-700">Arredondado para parcelas iguais (diferença de {formatCurrency(Math.abs(each * n - cents))}).</span>}
              </div>
            )}

            {kind === "recurring" && (
              <div>
                <p className="mb-1.5 text-sm font-medium text-stone-700">Até quando?</p>
                <div className="flex flex-wrap items-start gap-3">
                  <Segmented id="ends" value={f.ends} onChange={(v) => set({ ends: v })} options={[{ value: "never", label: "Sem data para acabar" }, { value: "date", label: "Até uma data" }]} />
                  {f.ends === "date" && <div className="w-44"><Input aria-label="Última data" type="date" value={f.endDate} onChange={(e) => set({ endDate: e.target.value })} error={errors.endDate} /></div>}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <Select label="Categoria" value={f.category} onChange={(e) => set({ category: e.target.value })}>
                {cats.map((c) => <option key={c}>{c}</option>)}
              </Select>
              <Select label="Forma de pagamento" value={f.paymentMethod} onChange={(e) => set({ paymentMethod: e.target.value as PaymentMethod })}>
                {Object.entries(PAYMENT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </div>

            {kind === "single" && (
              <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-stone-200 p-3">
                <input type="checkbox" checked={f.paid} onChange={(e) => set({ paid: e.target.checked })} className="h-4 w-4 accent-brand-700" />
                <span className="text-sm text-stone-700">{expense ? "Já está paga" : "Já recebi"}</span>
              </label>
            )}
          </motion.form>
        )}
      </AnimatePresence>
    </Modal>
  );
}
