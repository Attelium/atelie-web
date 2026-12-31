"use client";

import { CheckCircle2, Repeat } from "lucide-react";
import { useState } from "react";
import { Button } from "../ui/button";
import { Input, Select } from "../ui/field";
import { Segmented } from "../ui/misc";
import { Modal } from "../ui/modal";
import { MoneyInput } from "../ui/money-input";
import { useToast } from "../ui/toast";
import { noonIso } from "../finance/transaction-form";
import { billsApi, type Bill, type RecurringRule } from "@/lib/api/bills";
import { financeApi } from "@/lib/api/finance";
import { errorMessage } from "@/lib/api/http";
import type { PaymentMethod } from "@/lib/api/types";
import { useOnChange } from "@/lib/hooks";
import { centsToInput, EXPENSE_CATEGORIES, INCOME_CATEGORIES, MAX_CENTS, PAYMENT, parseMoney, TOO_HIGH } from "@/lib/labels";
import { ruleProgress } from "@/lib/recurrence";
import { formatCurrency, formatDate, toDateInput } from "@/lib/utils";

/** Pagar (ou receber) uma conta: prevista vira lançamento; pendente vira paga. */
export function PayModal({ bill, onClose, onPaid }: { bill: Bill | null; onClose: () => void; onPaid: () => void }) {
  const toast = useToast();
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("pix");
  const [error, setError] = useState<string | null>(null);
  const [dateError, setDateError] = useState<string>();
  const [saving, setSaving] = useState(false);

  useOnChange(bill, (b) => {
    if (!b) return;
    setAmount(centsToInput(b.amountCents));
    setDate(toDateInput(new Date()));
    setMethod(b.paymentMethod);
    setError(null);
    setDateError(undefined);
  });

  if (!bill) return <Modal open={false} onClose={onClose} title="">{null}</Modal>;
  const income = bill.type === "income";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!bill) return;
    const cents = parseMoney(amount);
    if (!Number.isFinite(cents) || cents <= 0) return setError("Digite um valor maior que zero.");
    if (cents > MAX_CENTS) return setError(TOO_HIGH);
    setError(null);
    if (!date) return setDateError(income ? "Escolha quando recebeu." : "Escolha quando pagou.");
    setDateError(undefined);
    setSaving(true);
    try {
      const input = {
        type: bill.type,
        description: bill.description,
        category: bill.category,
        amountCents: cents,
        date: noonIso(date),
        paymentMethod: method,
        paid: true,
        appointmentId: bill.appointmentId,
      };
      if (bill.transactionId) await financeApi.update(bill.transactionId, input);
      else await financeApi.create({ ...input, recurrenceId: bill.recurrenceId, occurrenceDate: bill.occurrenceDate });
      toast({ kind: "success", title: income ? "Recebimento registrado" : "Conta paga", description: `${bill.description} · ${formatCurrency(cents)}` });
      onPaid();
      onClose();
    } catch (err) {
      toast({ kind: "error", title: "Não foi possível registrar", description: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={income ? "Registrar recebimento" : "Pagar conta"}
      description={`${bill.description}${bill.installment && bill.installments ? ` · parcela ${bill.installment}/${bill.installments}` : ""} · vence ${formatDate(bill.date, { day: "2-digit", month: "short", year: "numeric" })}`}
      icon={<CheckCircle2 className="h-5 w-5" />}
      footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button type="submit" form="pay-form" loading={saving}>{income ? "Confirmar recebimento" : "Confirmar pagamento"}</Button></>}
    >
      <form id="pay-form" onSubmit={submit} className="space-y-4">
        {bill.estimated && <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-800">O valor desta conta muda a cada mês. Confira o valor da fatura: o sugerido é a média dos últimos pagamentos.</p>}
        <div className="grid grid-cols-2 gap-3">
          <MoneyInput label={income ? "Valor recebido" : "Valor pago"} value={amount} onChange={(e) => setAmount(e.target.value)} error={error ?? undefined} autoFocus />
          <Input label={income ? "Recebido em" : "Pago em"} type="date" value={date} onChange={(e) => setDate(e.target.value)} error={dateError} />
        </div>
        <Select label="Forma de pagamento" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
          {Object.entries(PAYMENT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
      </form>
    </Modal>
  );
}

/** Editar uma recorrência/parcelamento: valor novo vale dali pra frente; o passado não muda. */
export function RuleModal({ rule, today, onClose, onSaved }: { rule: RecurringRule | null; today: string; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ description: "", category: "", paymentMethod: "pix" as PaymentMethod, amount: "", effectiveFrom: "", ends: "never" as "never" | "date" | "count", endDate: "", installments: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useOnChange(rule, (r) => {
    if (!r) return;
    const next = ruleProgress(r, today).next;
    setF({
      description: r.description,
      category: r.category,
      paymentMethod: r.paymentMethod,
      amount: centsToInput(r.amountCents),
      effectiveFrom: next ?? today,
      ends: r.installments ? "count" : r.endDate ? "date" : "never",
      endDate: r.endDate ?? "",
      installments: r.installments ? String(r.installments) : "",
    });
    setErrors({});
  });

  if (!rule) return <Modal open={false} onClose={onClose} title="">{null}</Modal>;
  const cats = rule.type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const list = f.category && !cats.includes(f.category) ? [f.category, ...cats] : cats;
  const set = (patch: Partial<typeof f>) => setF((p) => ({ ...p, ...patch }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!rule) return;
    const cents = parseMoney(f.amount);
    const errs: Record<string, string> = {};
    if (f.description.trim().length < 2) errs.description = "Dê um nome para a conta.";
    if (!Number.isFinite(cents) || cents < 0) errs.amount = "Valor inválido.";
    else if (cents > MAX_CENTS) errs.amount = TOO_HIGH;
    else if (cents !== rule.amountCents && !f.effectiveFrom) errs.effectiveFrom = "Escolha a partir de quando.";
    if (f.ends === "date" && (!f.endDate || f.endDate < rule.startDate)) errs.endDate = "Data inválida.";
    if (f.ends === "count" && !(Number(f.installments) >= 1)) errs.installments = "Mínimo 1.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      await billsApi.updateRule(rule.id, {
        description: f.description.trim(),
        category: f.category,
        paymentMethod: f.paymentMethod,
        endDate: f.ends === "date" ? f.endDate : null,
        installments: f.ends === "count" ? Math.floor(Number(f.installments)) : null,
        amountCents: cents,
        effectiveFrom: f.effectiveFrom || undefined,
      });
      toast({ kind: "success", title: "Conta atualizada", description: cents !== rule.amountCents ? `Novo valor de ${formatCurrency(cents)} a partir de ${formatDate(`${f.effectiveFrom}T12:00:00`)}` : undefined });
      onSaved();
      onClose();
    } catch (err) {
      toast({ kind: "error", title: "Não foi possível salvar", description: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Editar conta recorrente"
      description="Mudanças de valor valem a partir da data escolhida; o que já foi pago fica como está."
      icon={<Repeat className="h-5 w-5" />}
      footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button type="submit" form="rule-form" loading={saving}>Salvar</Button></>}
    >
      <form id="rule-form" onSubmit={submit} className="space-y-4">
        <Input label="Descrição" value={f.description} onChange={(e) => set({ description: e.target.value })} error={errors.description} />
        <div className="grid grid-cols-2 gap-3">
          <MoneyInput label={rule.amountKind === "variable" ? "Valor estimado" : rule.installments ? "Valor da parcela" : "Valor"} value={f.amount} onChange={(e) => set({ amount: e.target.value })} error={errors.amount} />
          <Input label="Novo valor vale a partir de" type="date" value={f.effectiveFrom} min={rule.startDate} onChange={(e) => set({ effectiveFrom: e.target.value })} error={errors.effectiveFrom} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Select label="Categoria" value={f.category} onChange={(e) => set({ category: e.target.value })}>
            {list.map((c) => <option key={c}>{c}</option>)}
          </Select>
          <Select label="Forma de pagamento" value={f.paymentMethod} onChange={(e) => set({ paymentMethod: e.target.value as PaymentMethod })}>
            {Object.entries(PAYMENT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium text-stone-700">Até quando?</p>
          <div className="flex flex-wrap items-start gap-3">
            <Segmented id="rule-ends" value={f.ends} onChange={(v) => set({ ends: v })} options={[{ value: "never", label: "Sem fim" }, { value: "date", label: "Até a data" }, { value: "count", label: "Nº de parcelas" }]} />
            {f.ends === "date" && <div className="w-44"><Input aria-label="Última data" type="date" value={f.endDate} onChange={(e) => set({ endDate: e.target.value })} error={errors.endDate} /></div>}
            {f.ends === "count" && <div className="w-32"><Input aria-label="Parcelas" type="number" min={1} value={f.installments} onChange={(e) => set({ installments: e.target.value })} error={errors.installments} /></div>}
          </div>
        </div>
      </form>
    </Modal>
  );
}
