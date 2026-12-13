/**
 * CONTAS A PAGAR / A RECEBER — GET /api/finance/bills e /api/recurring (owner/admin).
 * A conta recorrente/parcelada é uma regra; as ocorrências futuras são calculadas pela API
 * e viram lançamento de verdade quando pagas (POST /api/transactions com recurrenceId).
 */
import { ApiError, http } from "./http";
import { pick } from "./mode";
import { latency, read } from "./mock/db";
import type { Period } from "./finance";
import type { PaymentMethod, TransactionType } from "./types";
import { toDateInput } from "../utils";

export type BillStatus = "paid" | "pending" | "overdue" | "skipped";
export type Frequency = "monthly" | "yearly";
export type AmountKind = "fixed" | "variable";

export interface Bill {
  /** id do lançamento ou "recorrência:data" para o que ainda é previsão. */
  key: string;
  source: "transaction" | "forecast";
  transactionId: string | null;
  recurrenceId: string | null;
  occurrenceDate: string | null;
  appointmentId: string | null;
  clientName: string | null;
  type: TransactionType;
  description: string;
  category: string;
  paymentMethod: PaymentMethod;
  amountCents: number;
  /** Vencimento (AAAA-MM-DD). */
  dueDate: string;
  /** Dia em que foi pago/recebido (AAAA-MM-DD), quando pago. */
  paidDate: string | null;
  /** Dias entre o vencimento e o pagamento (0 = em dia). */
  daysLate: number;
  /** Meio-dia local em ISO (mesmo formato dos lançamentos). */
  date: string;
  status: BillStatus;
  /** Valor variável (ex.: conta de luz): é uma estimativa até pagar. */
  estimated: boolean;
  frequency: Frequency | null;
  installment: number | null;
  installments: number | null;
}

export interface RecurringRule {
  id: string;
  type: TransactionType;
  description: string;
  category: string;
  paymentMethod: PaymentMethod;
  frequency: Frequency;
  amountKind: AmountKind;
  startDate: string;
  endDate: string | null;
  installments: number | null;
  /** Valor vigente hoje. */
  amountCents: number;
  amounts: { effectiveFrom: string; amountCents: number }[];
}

export interface RecurringInput {
  type: TransactionType;
  description: string;
  category: string;
  paymentMethod: PaymentMethod;
  frequency: Frequency;
  amountKind: AmountKind;
  startDate: string;
  endDate?: string | null;
  installments?: number | null;
  amountCents: number;
}

export interface RecurringUpdate {
  description: string;
  category: string;
  paymentMethod: PaymentMethod;
  endDate?: string | null;
  installments?: number | null;
  amountCents?: number;
  /** A partir de quando o novo valor vale (padrão: próxima ocorrência em aberto). */
  effectiveFrom?: string;
}

const qs = (o: Record<string, string>) => new URLSearchParams(o).toString();
const enc = encodeURIComponent;

const real = {
  list: (type: TransactionType, p: Period) => http<{ today: string; data: Bill[] }>(`/api/finance/bills?${qs({ type, from: p.from, to: p.to })}`),
  rules: () => http<{ data: RecurringRule[] }>("/api/recurring").then((r) => r.data),
  createRule: (i: RecurringInput) => http<RecurringRule>("/api/recurring", { method: "POST", body: i }),
  updateRule: (id: string, i: RecurringUpdate) => http<RecurringRule>(`/api/recurring/${enc(id)}`, { method: "PUT", body: i }),
  /** Encerra hoje (nada é apagado: o que já foi pago continua no histórico). */
  endRule: (id: string) => http<void>(`/api/recurring/${enc(id)}`, { method: "DELETE" }),
  skip: (id: string, occurrenceDate: string) => http<{ id: string }>(`/api/recurring/${enc(id)}/skip`, { method: "POST", body: { occurrenceDate } }),
};

const demoOnly = () => {
  throw new ApiError(400, "Contas recorrentes e parceladas precisam da API conectada (não funcionam no modo demonstração).");
};

/** Demonstração: só os lançamentos locais (sem recorrências). */
const mock: typeof real = {
  async list(type, p) {
    await latency();
    const today = toDateInput(new Date());
    const data = read()
      .transactions.filter((t) => t.type === type && ((t.date >= p.from && t.date < p.to) || (!t.paid && t.date < p.from)))
      .map((t): Bill => {
        const paidDate = toDateInput(new Date(t.date));
        const dueDate = t.paid ? (t.dueDate ?? paidDate) : paidDate;
        return {
          key: t.id,
          source: "transaction",
          transactionId: t.id,
          recurrenceId: null,
          occurrenceDate: null,
          appointmentId: t.appointmentId ?? null,
          clientName: null,
          type: t.type,
          description: t.description,
          category: t.category,
          paymentMethod: t.paymentMethod,
          amountCents: t.amountCents,
          dueDate,
          paidDate: t.paid ? paidDate : null,
          daysLate: t.paid ? Math.max(0, Math.round((Date.parse(paidDate) - Date.parse(dueDate)) / 86_400_000)) : 0,
          date: t.date,
          status: t.paid ? "paid" : dueDate < today ? "overdue" : "pending",
          estimated: false,
          frequency: null,
          installment: null,
          installments: null,
        };
      })
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    return { today, data };
  },
  async rules() {
    await latency();
    return [];
  },
  createRule: async () => demoOnly(),
  updateRule: async () => demoOnly(),
  endRule: async () => demoOnly(),
  skip: async () => demoOnly(),
};

export const billsApi = pick(real, mock);
