"use client";

import { ArrowDownCircle, ArrowUpCircle, CalendarCheck2, CircleDollarSign, Link2, Pencil, Repeat } from "lucide-react";
import { useState } from "react";
import { Button } from "../ui/button";
import { Input, Select } from "../ui/field";
import { Segmented } from "../ui/misc";
import { Modal } from "../ui/modal";
import { MoneyInput } from "../ui/money-input";
import { useToast } from "../ui/toast";
import { financeApi } from "@/lib/api/finance";
import { errorMessage } from "@/lib/api/http";
import type { PaymentMethod, Transaction, TransactionInput, TransactionType } from "@/lib/api/types";
import { useOnChange } from "@/lib/hooks";
import { centsToInput, EXPENSE_CATEGORIES, INCOME_CATEGORIES, MAX_CENTS, PAYMENT, parseMoney, TOO_HIGH } from "@/lib/labels";
import { formatCurrency, toDateInput } from "@/lib/utils";

/** O que abre o formulário: um tipo (novo lançamento) ou um lançamento existente (edição). */
export type TransactionFormTarget =
  | { mode: "create"; type: TransactionType; paid?: boolean; preset?: Partial<TransactionInput> }
  | { mode: "edit"; transaction: Transaction }
  | null;

const categoriesOf = (t: TransactionType, current?: string) => {
  const base = t === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  return current && !base.includes(current) ? [current, ...base] : base;
};

/** "AAAA-MM-DD" → meio-dia local em ISO (a data aparece igual em qualquer fuso do Brasil). */
export const noonIso = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d, 12).toISOString();
};

export function TransactionForm({ target, onClose, onSaved }: { target: TransactionFormTarget; onClose: () => void; onSaved: (t: Transaction) => void }) {
  const toast = useToast();
  const editing = target?.mode === "edit" ? target.transaction : null;
  const preset = target?.mode === "create" ? target.preset : undefined;
  const [t, setT] = useState<TransactionType>("income");
  const [f, setF] = useState({ description: "", amount: "", category: "", date: "", paymentMethod: "pix" as PaymentMethod, paid: true });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useOnChange(target, (target) => {
    if (!target) return;
    setErrors({});
    if (target.mode === "edit") {
      const x = target.transaction;
      setT(x.type);
      setF({ description: x.description, amount: centsToInput(x.amountCents), category: x.category || categoriesOf(x.type)[0], date: toDateInput(new Date(x.date)), paymentMethod: x.paymentMethod, paid: x.paid });
    } else {
      const p = target.preset ?? {};
      setT(target.type);
      setF({
        description: p.description ?? "",
        amount: p.amountCents ? centsToInput(p.amountCents) : "",
        category: p.category || categoriesOf(target.type)[0],
        date: p.date ? toDateInput(new Date(p.date)) : toDateInput(new Date()),
        paymentMethod: p.paymentMethod ?? "pix",
        paid: target.paid ?? true,
      });
    }
  });

  const cats = categoriesOf(t, f.category);

  /** Quitar uma conta em aberto: a data deixa de ser o vencimento e passa a ser hoje (dá para trocar). */
  function setPaid(paid: boolean) {
    const due = editing && !editing.paid ? toDateInput(new Date(editing.date)) : null;
    const today = toDateInput(new Date());
    setF((p) => ({ ...p, paid, date: due && paid && p.date === due ? today : due && !paid && p.date === today ? due : p.date }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const amountCents = parseMoney(f.amount);
    const errs: Record<string, string> = {};
    if (f.description.trim().length < 2) errs.description = "Descreva o lançamento.";
    if (!Number.isFinite(amountCents) || amountCents <= 0) errs.amount = "Digite um valor maior que zero.";
    else if (amountCents > MAX_CENTS) errs.amount = TOO_HIGH;
    if (!f.date) errs.date = "Escolha a data.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      const input: TransactionInput = {
        type: t,
        description: f.description.trim(),
        amountCents,
        category: f.category,
        date: noonIso(f.date),
        paymentMethod: f.paymentMethod,
        paid: f.paid,
        appointmentId: editing?.appointmentId ?? preset?.appointmentId ?? null,
        ...(preset?.recurrenceId ? { recurrenceId: preset.recurrenceId, occurrenceDate: preset.occurrenceDate } : {}),
      };
      const saved = editing ? await financeApi.update(editing.id, input) : await financeApi.create(input);
      toast({
        kind: "success",
        title: editing ? "Lançamento atualizado" : t === "income" ? (f.paid ? "Entrada registrada" : "Valor a receber registrado") : f.paid ? "Saída registrada" : "Conta a pagar registrada",
        description: formatCurrency(amountCents),
      });
      onSaved(saved);
      onClose();
    } catch (err) {
      toast({ kind: "error", title: "Não foi possível salvar", description: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  const income = t === "income";
  const title = editing ? "Editar lançamento" : income ? (f.paid ? "Nova entrada" : "Novo valor a receber") : f.paid ? "Nova saída" : "Nova conta a pagar";

  return (
    <Modal
      open={!!target}
      onClose={onClose}
      title={title}
      description={editing ? "Corrija valor, data, categoria, forma de pagamento ou situação." : income ? "Dinheiro que entrou (ou vai entrar)." : "Uma despesa ou conta do negócio."}
      icon={editing ? <Pencil className="h-5 w-5" /> : <CircleDollarSign className="h-5 w-5" />}
      footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button type="submit" form="tx-form" loading={saving}>{editing ? "Salvar alterações" : "Salvar"}</Button></>}
    >
      <form id="tx-form" onSubmit={submit} className="space-y-4">
        {editing?.appointmentId && (
          <p className="flex items-start gap-2 rounded-xl bg-sky-50 px-3 py-2.5 text-sm text-sky-800"><Link2 className="mt-0.5 h-4 w-4 shrink-0" /> Lançamento gerado pela agenda. Enquanto estiver “a receber”, a agenda continua atualizando valor e data.</p>
        )}
        {editing?.recurrenceId && (
          <p className="flex items-start gap-2 rounded-xl bg-violet-50 px-3 py-2.5 text-sm text-violet-800"><Repeat className="mt-0.5 h-4 w-4 shrink-0" /> Parte de uma conta recorrente/parcelada. A alteração vale só para este lançamento.</p>
        )}
        {preset?.recurrenceId && (
          <p className="flex items-start gap-2 rounded-xl bg-violet-50 px-3 py-2.5 text-sm text-violet-800"><CalendarCheck2 className="mt-0.5 h-4 w-4 shrink-0" /> Confira o valor real antes de salvar — para contas variáveis (luz, água) o valor sugerido é uma estimativa.</p>
        )}
        {!editing && !preset?.recurrenceId && (
          <Segmented id="txtype" className="w-full [&>button]:flex-1 [&>button]:justify-center" value={t} onChange={(v) => { setT(v); setF((p) => ({ ...p, category: categoriesOf(v)[0] })); }} options={[{ value: "income", label: "Entrada", icon: <ArrowUpCircle /> }, { value: "expense", label: "Saída", icon: <ArrowDownCircle /> }]} />
        )}
        <Input label="Descrição" placeholder={income ? "Ex.: Venda de shampoo" : "Ex.: Conta de luz"} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} error={errors.description} autoFocus={!editing} />
        <div className="grid grid-cols-2 gap-3">
          <MoneyInput label="Valor" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} error={errors.amount} />
          <Input label={f.paid ? "Data" : "Vencimento"} type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} error={errors.date} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Select label="Categoria" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
            {cats.map((c) => <option key={c}>{c}</option>)}
          </Select>
          <Select label="Forma de pagamento" value={f.paymentMethod} onChange={(e) => setF({ ...f, paymentMethod: e.target.value as PaymentMethod })}>
            {Object.entries(PAYMENT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </div>
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-stone-200 p-3">
          <input type="checkbox" checked={f.paid} onChange={(e) => setPaid(e.target.checked)} className="h-4 w-4 accent-brand-700" />
          <span className="text-sm text-stone-700">{income ? "Já recebi esse valor" : "Já paguei essa conta"}</span>
        </label>
      </form>
    </Modal>
  );
}
