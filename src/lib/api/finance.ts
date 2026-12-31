import { http } from "./http";
import { pick } from "./mode";
import { latency, read, update } from "./mock/db";
import type { FinanceSummary, Transaction, TransactionInput } from "./types";
import { toDateInput, uid } from "../utils";

export interface Period {
  from: string;
  to: string;
}
const qs = (p: Period) => new URLSearchParams({ from: p.from, to: p.to }).toString();

const enc = encodeURIComponent;

const real = {
  list: (p: Period) => http<{ data: Transaction[] }>(`/api/transactions?${qs(p)}`).then((r) => r.data),
  summary: (p: Period) => http<FinanceSummary>(`/api/finance/summary?${qs(p)}`),
  create: (i: TransactionInput) => http<Transaction>("/api/transactions", { method: "POST", body: i }),
  update: (id: string, i: TransactionInput) => http<Transaction>(`/api/transactions/${enc(id)}`, { method: "PUT", body: i }),
  remove: (id: string) => http<void>(`/api/transactions/${enc(id)}`, { method: "DELETE" }),
};

const monthKey = (iso: string) => iso.slice(0, 7);

const mock: typeof real = {
  async list(p) {
    await latency();
    return read()
      .transactions.filter((t) => t.date >= p.from && t.date < p.to)
      .sort((a, b) => b.date.localeCompare(a.date));
  },
  async summary(p) {
    await latency(500, 1000);
    const all = read().transactions;
    const inPeriod = all.filter((t) => t.date >= p.from && t.date < p.to);
    const paid = inPeriod.filter((t) => t.paid);
    const sum = (arr: Transaction[]) => arr.reduce((s, t) => s + t.amountCents, 0);
    const incomeCents = sum(paid.filter((t) => t.type === "income"));
    const expenseCents = sum(paid.filter((t) => t.type === "expense"));

    const months: string[] = [];
    const end = new Date(p.to);
    end.setDate(0);
    for (let i = 5; i >= 0; i--) {
      const d = new Date(end.getFullYear(), end.getMonth() - i, 1);
      months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
    }
    const monthly = months.map((m) => {
      const ts = all.filter((t) => t.paid && monthKey(t.date) === m);
      return { month: m, incomeCents: sum(ts.filter((t) => t.type === "income")), expenseCents: sum(ts.filter((t) => t.type === "expense")) };
    });

    const cats = new Map<string, { category: string; type: Transaction["type"]; amountCents: number }>();
    for (const t of paid) {
      const k = `${t.type}:${t.category}`;
      const c = cats.get(k) ?? { category: t.category, type: t.type, amountCents: 0 };
      c.amountCents += t.amountCents;
      cats.set(k, c);
    }
    return {
      incomeCents,
      expenseCents,
      balanceCents: incomeCents - expenseCents,
      pendingCents: sum(inPeriod.filter((t) => !t.paid && t.type === "income")),
      monthly,
      byCategory: [...cats.values()].sort((a, b) => b.amountCents - a.amountCents),
    };
  },
  async create(i) {
    await latency();
    const t = { ...i, id: uid() };
    update((d) => d.transactions.push(t));
    return t;
  },
  async update(id, i) {
    await latency();
    return update((d) => {
      const idx = d.transactions.findIndex((t) => t.id === id);
      const current = d.transactions[idx];
      // Igual à API: ao pagar, guarda o vencimento original; em aberto, a data é o vencimento.
      const dueDate = !i.paid || current.recurrenceId ? null : (current.dueDate ?? (current.paid ? null : toDateInput(new Date(current.date))));
      // Reabrir sem escolher outra data devolve o vencimento original.
      const reopened = !i.paid && current.paid && i.date === current.date;
      const original = reopened ? (current.occurrenceDate ?? current.dueDate) : null;
      const date = original ? new Date(`${original.slice(0, 10)}T12:00:00`).toISOString() : i.date;
      d.transactions[idx] = { ...i, date, id, dueDate };
      return d.transactions[idx];
    });
  },
  async remove(id) {
    await latency();
    update((d) => {
      d.transactions = d.transactions.filter((t) => t.id !== id);
    });
  },
};

export const financeApi = pick(real, mock);
