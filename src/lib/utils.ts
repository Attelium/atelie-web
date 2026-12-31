import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const formatCurrency = (cents: number) => currency.format(cents / 100);

export function formatDate(iso: string, opts: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short", year: "numeric" }) {
  return new Intl.DateTimeFormat("pt-BR", opts).format(new Date(iso));
}

export const formatTime = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

export function relativeDays(iso: string) {
  const diff = Math.round((startOfDay(new Date(iso)).getTime() - startOfDay(new Date()).getTime()) / 86_400_000);
  if (diff === 0) return "hoje";
  if (diff === 1) return "amanhã";
  if (diff === -1) return "ontem";
  return new Intl.RelativeTimeFormat("pt-BR", { numeric: "auto" }).format(diff, "day");
}

export function startOfDay(d: Date) {
  const c = new Date(d);
  c.setHours(0, 0, 0, 0);
  return c;
}

export function addDays(d: Date, n: number) {
  const c = new Date(d);
  c.setDate(c.getDate() + n);
  return c;
}

export const sameDay = (a: Date, b: Date) => startOfDay(a).getTime() === startOfDay(b).getTime();

export function toDateInput(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

/** Formata telefone brasileiro enquanto a pessoa digita; com "+" na frente, deixa o número de fora como está. */
export function maskPhone(v: string) {
  const all = v.replace(/\D/g, "");
  if (v.trim().startsWith("+")) return `+${all.slice(0, 15)}`;
  // Colado com o 55 do Brasil e sem "+": o código do país não faz parte do DDD.
  const pasted = !v.includes("(") && all.startsWith("55") && (all.length === 12 || all.length === 13);
  const d = (pasted ? all.slice(2) : all).slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/** wa.me pede o número com o código do país: só o brasileiro sem código (10 ou 11 dígitos) recebe o 55. */
export function whatsappLink(phone: string) {
  const all = phone.replace(/\D/g, "");
  if (phone.trim().startsWith("+")) return `https://wa.me/${all}`;
  const d = all.replace(/^0+/, "");
  return `https://wa.me/${d.length === 10 || d.length === 11 ? `55${d}` : d}`;
}

export const normalize = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** "2026-12-17" ou "2026-12-17T00:00:00.000Z" → "17/12" (sem converter fuso). */
export function shortDay(s: string) {
  const [, m, d] = s.slice(0, 10).split("-");
  return `${d}/${m}`;
}
