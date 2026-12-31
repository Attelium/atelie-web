"use client";

import { Input, Select, Textarea } from "../ui/field";
import { Badge, type BadgeTone } from "../ui/misc";
import { MoneyInput } from "../ui/money-input";
import type { AdminLicense, AdminState, LicenseInput } from "@/lib/api/admin";
import type { LicenseStatus } from "@/lib/api/types";
import { centsToInput, parseMoney } from "@/lib/labels";
import { addDays, cn, formatDate, toDateInput } from "@/lib/utils";

export const STATE: Record<AdminState, { label: string; tone: BadgeTone; dot: string }> = {
  active: { label: "Ativa", tone: "green", dot: "bg-emerald-500" },
  trial: { label: "Teste grátis", tone: "blue", dot: "bg-sky-500" },
  expiring: { label: "Vence em breve", tone: "amber", dot: "bg-amber-500" },
  expired: { label: "Vencida", tone: "red", dot: "bg-red-500" },
  suspended: { label: "Suspensa", tone: "red", dot: "bg-rose-600" },
  cancelled: { label: "Cancelada", tone: "neutral", dot: "bg-stone-400" },
};

export const STATUS_LABEL: Record<LicenseStatus, string> = { trial: "Teste grátis", active: "Ativa", suspended: "Suspensa", cancelled: "Cancelada" };

export const PLANS = ["Teste", "Básico", "Profissional", "Premium"];

export function StateBadge({ state }: { state: AdminState }) {
  return <Badge tone={STATE[state].tone}>{STATE[state].label}</Badge>;
}

/** "Vence hoje", "Vence em 12 dias (03/01/2027)", "Venceu há 3 dias", "Sem vencimento". */
export function ExpiryText({ license, className }: { license: Pick<AdminLicense, "expiresAt" | "daysLeft">; className?: string }) {
  if (!license.expiresAt) return <span className={cn("text-stone-500", className)}>Sem vencimento</span>;
  const d = license.daysLeft ?? 0;
  const date = formatDate(license.expiresAt, { day: "2-digit", month: "2-digit", year: "numeric" });
  if (new Date(license.expiresAt) <= new Date())
    return <span className={cn("text-red-600", className)}>Venceu {d >= 0 ? "hoje" : `há ${-d} ${d === -1 ? "dia" : "dias"}`} · {date}</span>;
  return (
    <span className={cn(d <= 7 ? "text-amber-700" : "text-stone-600", className)}>
      {d <= 0 ? "Vence hoje" : d === 1 ? "Vence amanhã" : `Vence em ${d} dias`} · {date}
    </span>
  );
}

/** Estado do formulário de licença (valores como texto, prontos para inputs). */
export interface LicenseDraft {
  status: LicenseStatus;
  plan: string;
  noExpiry: boolean;
  expiresOn: string; // AAAA-MM-DD
  price: string;
  unlimitedUsers: boolean;
  maxUsers: string;
  notes: string;
}

export function draftFrom(l?: AdminLicense & { notes?: string }): LicenseDraft {
  if (!l)
    return { status: "trial", plan: "Teste", noExpiry: false, expiresOn: toDateInput(addDays(new Date(), 14)), price: "", unlimitedUsers: true, maxUsers: "", notes: "" };
  return {
    status: l.status,
    plan: l.plan,
    noExpiry: !l.expiresAt,
    expiresOn: l.expiresAt ? toDateInput(new Date(l.expiresAt)) : toDateInput(addDays(new Date(), 30)),
    price: l.monthlyPriceCents ? centsToInput(l.monthlyPriceCents) : "",
    unlimitedUsers: l.maxUsers === null,
    maxUsers: l.maxUsers ? String(l.maxUsers) : "",
    notes: l.notes ?? "",
  };
}

/** Teto da mensalidade na API. */
const MAX_MONTHLY = 100_000_000;

export function draftErrors(d: LicenseDraft) {
  const e: Partial<Record<keyof LicenseDraft, string>> = {};
  if (d.plan.trim().length < 2) e.plan = "Informe o plano.";
  if (!d.noExpiry && !d.expiresOn) e.expiresOn = "Escolha a data de vencimento.";
  if (d.price && Number.isNaN(parseMoney(d.price))) e.price = "Valor inválido.";
  else if (d.price && parseMoney(d.price) > MAX_MONTHLY) e.price = "O valor máximo é R$ 1 milhão.";
  if (!d.unlimitedUsers && !(Number(d.maxUsers) >= 1)) e.maxUsers = "Mínimo 1.";
  return e;
}

/** Vencimento no fim do dia escolhido (23:59:59 no horário local). */
export function draftToInput(d: LicenseDraft): LicenseInput {
  const [y, m, day] = d.expiresOn.split("-").map(Number);
  return {
    status: d.status,
    plan: d.plan.trim(),
    expiresAt: d.noExpiry ? null : new Date(y, m - 1, day, 23, 59, 59).toISOString(),
    monthlyPriceCents: d.price ? Math.max(0, parseMoney(d.price)) : 0,
    maxUsers: d.unlimitedUsers ? null : Math.floor(Number(d.maxUsers)),
    notes: d.notes,
  };
}

export function LicenseFields({ draft, onChange, errors = {} }: { draft: LicenseDraft; onChange: (d: LicenseDraft) => void; errors?: Partial<Record<keyof LicenseDraft, string>> }) {
  const set = <K extends keyof LicenseDraft>(k: K, v: LicenseDraft[K]) => onChange({ ...draft, [k]: v });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Select label="Situação" value={draft.status} onChange={(e) => set("status", e.target.value as LicenseStatus)}>
        {(Object.keys(STATUS_LABEL) as LicenseStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
      </Select>
      <div>
        <Input label="Plano" list="admin-plans" value={draft.plan} onChange={(e) => set("plan", e.target.value)} error={errors.plan} />
        <datalist id="admin-plans">{PLANS.map((p) => <option key={p} value={p} />)}</datalist>
      </div>
      <div>
        <Input label="Vencimento" type="date" value={draft.expiresOn} disabled={draft.noExpiry} onChange={(e) => set("expiresOn", e.target.value)} error={errors.expiresOn} />
        <label className="mt-2 flex items-center gap-2 text-sm text-stone-600">
          <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={draft.noExpiry} onChange={(e) => set("noExpiry", e.target.checked)} /> Sem vencimento
        </label>
        {!draft.noExpiry && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {[7, 30, 90, 365].map((n) => (
              <button key={n} type="button" onClick={() => set("expiresOn", toDateInput(addDays(new Date(), n)))} className="rounded-lg bg-stone-100 px-2 py-1 text-xs font-medium text-stone-600 hover:bg-stone-200">
                hoje +{n === 365 ? "1 ano" : `${n}d`}
              </button>
            ))}
          </div>
        )}
      </div>
      <MoneyInput label="Mensalidade" optional value={draft.price} onChange={(e) => set("price", e.target.value)} error={errors.price} />
      <div>
        <Input label="Limite de usuários" type="number" min={1} value={draft.maxUsers} disabled={draft.unlimitedUsers} onChange={(e) => set("maxUsers", e.target.value)} error={errors.maxUsers} />
        <label className="mt-2 flex items-center gap-2 text-sm text-stone-600">
          <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={draft.unlimitedUsers} onChange={(e) => set("unlimitedUsers", e.target.checked)} /> Sem limite
        </label>
      </div>
      <div className="sm:col-span-2">
        <Textarea label="Anotações internas" optional rows={3} placeholder="Ex.: pagamento via Pix todo dia 10" value={draft.notes} onChange={(e) => set("notes", e.target.value)} />
      </div>
    </div>
  );
}
