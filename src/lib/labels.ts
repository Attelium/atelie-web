import type { AppointmentStatus, PaymentMethod, ServiceColor } from "./api/types";
import type { BadgeTone } from "@/components/ui/misc";

export const STATUS: Record<AppointmentStatus, { label: string; tone: BadgeTone }> = {
  scheduled: { label: "Agendado", tone: "blue" },
  confirmed: { label: "Confirmado", tone: "brand" },
  completed: { label: "Concluído", tone: "green" },
  cancelled: { label: "Cancelado", tone: "neutral" },
  no_show: { label: "Não compareceu", tone: "red" },
};

export const PAYMENT: Record<PaymentMethod, string> = {
  pix: "Pix",
  cash: "Dinheiro",
  credit: "Cartão de crédito",
  debit: "Cartão de débito",
  transfer: "Transferência",
  other: "Outro",
};

export const SERVICE_COLORS: Record<ServiceColor, { dot: string; soft: string; border: string; label: string }> = {
  plum: { dot: "bg-brand-500", soft: "bg-brand-50 text-brand-800", border: "border-l-brand-500", label: "Ameixa" },
  rose: { dot: "bg-rose-500", soft: "bg-rose-50 text-rose-800", border: "border-l-rose-500", label: "Rosa" },
  amber: { dot: "bg-amber-500", soft: "bg-amber-50 text-amber-800", border: "border-l-amber-500", label: "Âmbar" },
  emerald: { dot: "bg-emerald-500", soft: "bg-emerald-50 text-emerald-800", border: "border-l-emerald-500", label: "Verde" },
  sky: { dot: "bg-sky-500", soft: "bg-sky-50 text-sky-800", border: "border-l-sky-500", label: "Azul" },
  violet: { dot: "bg-violet-500", soft: "bg-violet-50 text-violet-800", border: "border-l-violet-500", label: "Violeta" },
};

export const INCOME_CATEGORIES = ["Atendimentos", "Produtos", "Pacotes", "Outros"];
export const EXPENSE_CATEGORIES = ["Aluguel", "Materiais", "Contas", "Salários", "Equipamentos", "Manutenção", "Marketing", "Impostos", "Outros"];

export function formatDuration(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} min`;
  return m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`;
}

/** Teto de um valor na API: R$ 20 milhões. */
export const MAX_CENTS = 2_000_000_000;
export const TOO_HIGH = "O valor máximo é R$ 20 milhões.";

/** "R$ 90,00" -> 9000 ; aceita "90", "90,5", "1.234,56" */
export function parseMoney(v: string) {
  const clean = v.replace(/[^\d,.-]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
  const n = Number.parseFloat(clean);
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
}
export const centsToInput = (c: number) => (c / 100).toFixed(2).replace(".", ",");
