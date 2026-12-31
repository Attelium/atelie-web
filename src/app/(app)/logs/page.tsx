"use client";

import { AnimatePresence, motion } from "motion/react";
import {
  ChevronDown,
  Globe,
  History,
  KeyRound,
  LogIn,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  SkipForward,
  Trash2,
  Upload,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { RequirePermission } from "@/components/auth/require-permission";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { Badge, Card, EmptyState, ErrorState, PageHeader, Segmented } from "@/components/ui/misc";
import { Skeleton, SkeletonRows } from "@/components/ui/skeleton";
import { auditApi, type AuditEntry, type AuditFilter } from "@/lib/api/audit";
import { errorMessage } from "@/lib/api/http";
import { useAuth } from "@/components/auth/auth-provider";
import { teamApi } from "@/lib/api/team";
import type { AppointmentStatus, PaymentMethod, Role } from "@/lib/api/types";
import { useResource } from "@/lib/hooks";
import { PAYMENT, STATUS } from "@/lib/labels";
import { ROLE_LABEL } from "@/lib/permissions";
import { addDays, cn, formatCurrency, formatDate, formatTime, toDateInput } from "@/lib/utils";

export default function LogsPage() {
  return (
    <RequirePermission permission="audit.view">
      <Logs />
    </RequirePermission>
  );
}

/* ---------- vocabulário ---------- */

const ENTITY: Record<string, { noun: string; article: "o" | "a"; label: string }> = {
  appointment: { noun: "agendamento", article: "o", label: "Agenda" },
  client: { noun: "cliente", article: "o", label: "Clientes" },
  service: { noun: "serviço", article: "o", label: "Serviços" },
  transaction: { noun: "lançamento", article: "o", label: "Financeiro" },
  user: { noun: "usuário", article: "o", label: "Equipe" },
  business: { noun: "dados do negócio", article: "o", label: "Negócio" },
  license: { noun: "licença", article: "a", label: "Licença" },
  session: { noun: "acesso", article: "o", label: "Acessos" },
  migration: { noun: "importação", article: "a", label: "Importação" },
  recurring: { noun: "conta recorrente", article: "a", label: "Contas recorrentes" },
};

/** Os mesmos grupos que os cards do resumo contam. */
const CREATED = "create,register";
const CHANGED = "update,status_change,license_update,license_extend";

const ACTIONS: { value: string; label: string }[] = [
  { value: CREATED, label: "Criações" },
  { value: CHANGED, label: "Todas as alterações" },
  { value: "update", label: "Edições" },
  { value: "status_change", label: "Mudança de status" },
  { value: "delete", label: "Exclusões" },
  { value: "login", label: "Entradas no sistema" },
  { value: "login_failed", label: "Tentativas de acesso negadas" },
  { value: "password_reset", label: "Senhas redefinidas" },
  { value: "license_update", label: "Licença alterada" },
  { value: "license_extend", label: "Licença renovada" },
  { value: "skip", label: "Contas puladas" },
];

const ACTION_STYLE: Record<string, { icon: LucideIcon; tone: string; verb: string }> = {
  create: { icon: Plus, tone: "bg-emerald-50 text-emerald-600", verb: "criou" },
  register: { icon: Plus, tone: "bg-emerald-50 text-emerald-600", verb: "criou" },
  update: { icon: Pencil, tone: "bg-sky-50 text-sky-600", verb: "alterou" },
  status_change: { icon: RefreshCw, tone: "bg-violet-50 text-violet-600", verb: "mudou o status d" },
  delete: { icon: Trash2, tone: "bg-red-50 text-red-600", verb: "excluiu" },
  login: { icon: LogIn, tone: "bg-stone-100 text-stone-600", verb: "entrou no sistema" },
  login_failed: { icon: ShieldAlert, tone: "bg-amber-50 text-amber-600", verb: "teve o acesso negado" },
  password_reset: { icon: KeyRound, tone: "bg-amber-50 text-amber-600", verb: "redefiniu a senha d" },
  license_update: { icon: ShieldCheck, tone: "bg-brand-50 text-brand-700", verb: "alterou" },
  license_extend: { icon: ShieldCheck, tone: "bg-brand-50 text-brand-700", verb: "renovou" },
  v3_import: { icon: Upload, tone: "bg-sky-50 text-sky-600", verb: "importou dados" },
  skip: { icon: SkipForward, tone: "bg-stone-100 text-stone-600", verb: "pulou" },
};

const AUTO_REASON: Record<string, string> = {
  appointment_confirmed: "ao confirmar o agendamento",
  appointment_completed: "ao concluir o atendimento",
  appointment_reopened: "ao desfazer a conclusão",
  appointment_unconfirmed: "o agendamento deixou de estar confirmado",
};

const FIELD: Record<string, string> = {
  frequency: "Frequência",
  amountKind: "Tipo de valor",
  startDate: "Primeiro vencimento",
  endDate: "Termina em",
  installments: "Parcelas",
  amounts: "Histórico de valores",
  occurrenceDate: "Vencimento da ocorrência",
  recurrenceId: "Recorrência",
  name: "Nome",
  email: "E-mail",
  phone: "Telefone",
  notes: "Observações",
  birthday: "Aniversário",
  role: "Papel",
  active: "Ativo",
  password: "Senha",
  passwordChanged: "Senha trocada",
  description: "Descrição",
  priceCents: "Preço",
  durationMinutes: "Duração",
  color: "Cor",
  clientId: "Cliente",
  clientName: "Cliente",
  serviceId: "Serviço",
  serviceName: "Serviço",
  professionalId: "Profissional",
  professionalName: "Profissional",
  startsAt: "Início",
  endsAt: "Fim",
  status: "Status",
  type: "Tipo",
  amountCents: "Valor",
  category: "Categoria",
  paymentMethod: "Forma de pagamento",
  paid: "Pago",
  paidAt: "Pago em",
  dueDate: "Vencimento",
  date: "Data",
  appointmentId: "Agendamento",
  licenseStatus: "Situação da licença",
  licenseExpiresAt: "Vence em",
  licenseNotes: "Anotações da licença",
  plan: "Plano",
  monthlyPriceCents: "Mensalidade",
  maxUsers: "Limite de usuários",
  businessName: "Negócio",
  ownerName: "Responsável",
  ownerEmail: "E-mail do responsável",
};
const HIDDEN = new Set(["id", "businessId", "createdAt", "updatedAt", "passwordHash"]);

const LICENSE_STATUS: Record<string, string> = { trial: "Teste grátis", active: "Ativa", suspended: "Suspensa", cancelled: "Cancelada" };
const TX_STATUS: Record<string, string> = { pending: "Em aberto", effective: "Pago/recebido", cancelled: "Cancelado" };
const TX_TYPE: Record<string, string> = { income: "Entrada", expense: "Saída" };
const FAIL_REASON: Record<string, string> = { wrong_password: "senha incorreta", inactive_user: "usuário desativado" };

const ISO_DT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const ISO_D = /^\d{4}-\d{2}-\d{2}$/;

function formatValue(key: string, v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "Sim" : "Não";
  if (typeof v === "number") {
    if (/Cents$/.test(key)) return formatCurrency(v);
    if (key === "durationMinutes") return `${v} min`;
    return v.toLocaleString("pt-BR");
  }
  if (typeof v === "string") {
    if (key === "status" && v in STATUS) return STATUS[v as AppointmentStatus].label;
    if (key === "licenseStatus") return LICENSE_STATUS[v] ?? v;
    if (key === "paymentMethod") return PAYMENT[v as PaymentMethod] ?? v;
    if (key === "role") return ROLE_LABEL[v as Role] ?? v;
    if (key === "type") return TX_TYPE[v] ?? v;
    if (key === "status" && v in TX_STATUS) return TX_STATUS[v];
    if (key === "frequency") return v === "monthly" ? "Mensal" : v === "yearly" ? "Anual" : v;
    if (key === "amountKind") return v === "variable" ? "Varia a cada mês" : "Fixo";
    if (ISO_DT.test(v)) return `${formatDate(v)} ${formatTime(v)}`;
    if (ISO_D.test(v)) return formatDate(`${v}T12:00:00`);
    return v;
  }
  if (key === "amounts" && Array.isArray(v))
    return v.map((x: { effectiveFrom?: string; amountCents?: number }) => `${formatCurrency(x.amountCents ?? 0)} desde ${x.effectiveFrom ? formatDate(`${x.effectiveFrom}T12:00:00`) : "—"}`).join("; ");
  return JSON.stringify(v);
}

function actorOf(e: AuditEntry) {
  const a = e.details?.actor;
  if (a?.kind === "platform") return { name: a.name ? `${a.name} (suporte)` : "Suporte do sistema", support: true, role: null as Role | null };
  return { name: e.user?.name ?? a?.name ?? "Sistema", support: false, role: (a?.role ?? null) as Role | null };
}

function sentence(e: AuditEntry) {
  const style = ACTION_STYLE[e.action];
  const ent = e.entityType ? ENTITY[e.entityType] : undefined;
  const label = e.details?.label;
  const meta = e.details?.meta ?? {};
  const target = ent ? `${ent.article} ${ent.noun}` : "um registro";
  switch (e.action) {
    case "login":
      return "entrou no sistema";
    case "login_failed":
      return `teve o acesso negado${meta.reason ? ` (${FAIL_REASON[String(meta.reason)] ?? meta.reason})` : ""}`;
    case "register":
      return `criou a conta do negócio${label ? ` ${label}` : ""}`;
    case "status_change":
      return `mudou o status do agendamento de ${formatValue("status", meta.from)} para ${formatValue("status", meta.to)}`;
    case "password_reset":
      return "redefiniu a senha do usuário";
    case "license_extend":
      return `renovou a licença${meta.days ? ` por ${meta.days} dias` : ""}`;
    case "license_update":
      return "alterou a licença";
    case "v3_import":
      return "importou dados de outro sistema";
    case "create":
    case "update":
    case "delete":
      return `${style.verb} ${target}${meta.automatic ? ` (automático, ${AUTO_REASON[String(meta.reason)] ?? "pela agenda"})` : ""}`;
    case "skip":
      return "pulou a ocorrência da conta";
    default:
      return `${e.action.replaceAll("_", " ")} ${ent ? target : ""}`.trim();
  }
}

function browserOf(ua: string | null | undefined) {
  if (!ua) return null;
  const os = /Android/i.test(ua) ? "Android" : /iPhone|iPad/i.test(ua) ? "iPhone/iPad" : /Windows/i.test(ua) ? "Windows" : /Mac OS/i.test(ua) ? "Mac" : /Linux/i.test(ua) ? "Linux" : null;
  const br = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : /node|undici|curl/i.test(ua) ? "Integração" : "Navegador";
  return os ? `${br} no ${os}` : br;
}

/* ---------- página ---------- */

type PeriodKey = "today" | "7d" | "30d" | "90d" | "custom";
const PAGE_SIZE = 30;
/** Limite da API para o resumo; a lista não tem limite. */
const MAX_SUMMARY_DAYS = 366;

function rangeOf(key: PeriodKey, custom: { from: string; to: string }) {
  const today = new Date();
  const to = toDateInput(today);
  switch (key) {
    case "today":
      return { from: to, to };
    case "30d":
      return { from: toDateInput(addDays(today, -29)), to };
    case "90d":
      return { from: toDateInput(addDays(today, -89)), to };
    case "custom":
      return custom;
    default:
      return { from: toDateInput(addDays(today, -6)), to };
  }
}

function Logs() {
  const { demo } = useAuth();
  const [periodKey, setPeriodKey] = useState<PeriodKey>("7d");
  const [custom, setCustom] = useState(() => ({ from: toDateInput(addDays(new Date(), -29)), to: toDateInput(new Date()) }));
  const [userId, setUserId] = useState("");
  const [entityType, setEntityType] = useState("");
  const [action, setAction] = useState("");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);

  const customValid = !!custom.from && !!custom.to && custom.from <= custom.to;
  const range = rangeOf(periodKey === "custom" && !customValid ? "30d" : periodKey, custom);
  const filter: AuditFilter = { from: range.from, to: range.to, userId: userId || undefined, entityType: entityType || undefined, action: action || undefined, q: q || undefined };
  const key = JSON.stringify(filter);

  const team = useResource(() => teamApi.list().catch(() => []), []);
  const tooLong = daysBetween(range.from, range.to) > MAX_SUMMARY_DAYS;
  const summary = useResource(() => (tooLong ? Promise.resolve(undefined) : auditApi.report(range.from, range.to)), [range.from, range.to]);
  const first = useResource(() => auditApi.list({ ...filter, page: 1, pageSize: PAGE_SIZE }), [key]);

  // Páginas seguintes ("Carregar mais"), zeradas quando o filtro muda.
  const [more, setMore] = useState<{ key: string; entries: AuditEntry[]; page: number }>({ key, entries: [], page: 1 });
  const extra = more.key === key ? more : { key, entries: [], page: 1 };
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);

  const entries = useMemo(() => [...(first.data?.data ?? []), ...extra.entries], [first.data, extra.entries]);
  const total = first.data?.total ?? 0;
  const hasMore = entries.length < total;

  async function loadMore() {
    setLoadingMore(true);
    setMoreError(null);
    try {
      const next = await auditApi.list({ ...filter, page: extra.page + 1, pageSize: PAGE_SIZE });
      setMore({ key, entries: [...extra.entries, ...next.data], page: extra.page + 1 });
    } catch (e) {
      setMoreError(errorMessage(e));
    } finally {
      setLoadingMore(false);
    }
  }

  const groups = useMemo(() => {
    const map = new Map<string, AuditEntry[]>();
    for (const e of entries) {
      const d = toDateInput(new Date(e.createdAt));
      if (!map.has(d)) map.set(d, []);
      map.get(d)!.push(e);
    }
    return [...map.entries()];
  }, [entries]);

  const filtered = !!(userId || entityType || action || q);
  const clear = () => {
    setUserId("");
    setEntityType("");
    setAction("");
    setSearch("");
    setQ("");
  };

  return (
    <>
      <PageHeader
        icon={<History className="h-6 w-6" />}
        title="Logs de alterações"
        description="Tudo o que foi criado, alterado ou excluído no sistema — quem fez, quando e o que mudou."
        actions={<Button variant="outline" onClick={() => { first.reload(); summary.reload(); }}><RefreshCw className="h-4 w-4" /> Atualizar</Button>}
      />

      {demo && (
        <Card className="mb-5 border-amber-200 bg-amber-50/60 p-4 text-sm text-amber-800">
          No modo demonstração as alterações não são registradas. Conecte-se à API para ver o histórico real.
        </Card>
      )}

      {tooLong ? (
        <Card className="mb-5 border-amber-200 bg-amber-50/60 p-4 text-sm text-amber-800">O resumo aparece em períodos de até {MAX_SUMMARY_DAYS} dias. A lista abaixo mostra o período inteiro.</Card>
      ) : summary.error ? (
        <Card className="mb-5"><ErrorState message={summary.error} onRetry={() => summary.reload()} /></Card>
      ) : (
        <Summary data={summary.data} loading={summary.loading} onPickUser={(id) => setUserId(id ?? "")} onPickAction={(a) => { clear(); setAction(a); }} />
      )}

      <Card className="mb-5 space-y-4 p-4">
        <div className="scrollbar-thin overflow-x-auto">
          <Segmented
            id="logs-period"
            value={periodKey}
            onChange={setPeriodKey}
            options={[
              { value: "today", label: "Hoje" },
              { value: "7d", label: "7 dias" },
              { value: "30d", label: "30 dias" },
              { value: "90d", label: "90 dias" },
              { value: "custom", label: "Personalizado" },
            ]}
          />
        </div>
        {periodKey === "custom" && (
          <div className="grid max-w-md grid-cols-2 gap-3">
            <Input label="De" type="date" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
            <Input label="Até" type="date" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} error={!customValid ? "Data final antes da inicial." : undefined} />
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Input aria-label="Buscar" placeholder="Buscar por nome, cliente, serviço…" icon={<Search />} value={search} onChange={(e) => setSearch(e.target.value)} />
          <Select aria-label="Pessoa" value={userId} onChange={(e) => setUserId(e.target.value)}>
            <option value="">Todas as pessoas</option>
            {(team.data ?? []).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </Select>
          <Select aria-label="Área" value={entityType} onChange={(e) => setEntityType(e.target.value)}>
            <option value="">Todas as áreas</option>
            {Object.entries(ENTITY).filter(([k]) => k !== "migration").map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </Select>
          <Select aria-label="Ação" value={action} onChange={(e) => setAction(e.target.value)}>
            <option value="">Todas as ações</option>
            {ACTIONS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
          </Select>
        </div>
        {filtered && (
          <button onClick={clear} className="text-sm font-medium text-brand-700 hover:underline">Limpar filtros</button>
        )}
      </Card>

      {first.loading ? (
        <Card className="p-5"><SkeletonRows rows={6} /></Card>
      ) : first.error ? (
        <Card><ErrorState message={first.error} onRetry={() => first.reload()} /></Card>
      ) : !entries.length ? (
        <Card>
          <EmptyState icon={<History />} title={filtered ? "Nada encontrado" : "Nenhuma alteração no período"} description={filtered ? "Tente outros filtros ou um período maior." : "Quando alguém criar, alterar ou excluir algo, vai aparecer aqui."} />
        </Card>
      ) : (
        <div className="space-y-5">
          <p className="text-sm text-stone-500">{total.toLocaleString("pt-BR")} {total === 1 ? "registro" : "registros"}</p>
          {groups.map(([day, list]) => (
            <section key={day}>
              <h3 className="mb-2 px-1 text-xs font-semibold tracking-wide text-stone-500 uppercase">{dayTitle(day)}</h3>
              <Card className="divide-y divide-stone-100 overflow-hidden">
                {list.map((e) => <Entry key={e.id} e={e} />)}
              </Card>
            </section>
          ))}
          {hasMore && (
            <div className="flex flex-col items-center gap-2">
              {moreError && <p className="text-sm text-red-600">{moreError}</p>}
              <Button variant="outline" loading={loadingMore} onClick={loadMore}>Carregar mais ({(total - entries.length).toLocaleString("pt-BR")} restantes)</Button>
            </div>
          )}
        </div>
      )}
    </>
  );
}

const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;

function dayTitle(day: string) {
  const today = toDateInput(new Date());
  const yesterday = toDateInput(addDays(new Date(), -1));
  if (day === today) return "Hoje";
  if (day === yesterday) return "Ontem";
  return new Date(`${day}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

function Summary({ data, loading, onPickUser, onPickAction }: { data?: import("@/lib/api/audit").AuditReport; loading: boolean; onPickUser: (id: string | null) => void; onPickAction: (a: string) => void }) {
  if (loading) return <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}</div>;
  if (!data) return null;
  const count = (actions: string) => data.byAction.filter((x) => actions.split(",").includes(x.action)).reduce((s, x) => s + x.count, 0);
  const cards = [
    { label: "Registros no período", value: data.total, action: "" },
    { label: "Criações", value: count(CREATED), action: CREATED },
    { label: "Alterações", value: count(CHANGED), action: CHANGED },
    { label: "Exclusões", value: count("delete"), action: "delete" },
  ];
  const people = data.byUser.slice(0, 5);
  const top = people[0]?.count ?? 0;
  return (
    <div className="mb-5 grid gap-5 xl:grid-cols-3">
      <div className="grid grid-cols-2 gap-3 xl:col-span-2">
        {cards.map((c) => (
          <button key={c.label} onClick={() => onPickAction(c.action)} className="text-left">
            <Card className="h-full p-4 transition hover:border-brand-200">
              <p className="text-sm text-stone-500">{c.label}</p>
              <p className="mt-1 font-display text-2xl font-semibold text-stone-900">{c.value.toLocaleString("pt-BR")}</p>
              {c.label === "Exclusões" && c.value > 0 && <Badge tone="red" className="mt-1">ver o que foi excluído</Badge>}
            </Card>
          </button>
        ))}
      </div>
      <Card className="p-4">
        <p className="mb-3 text-sm font-semibold text-stone-900">Quem mais mexeu no sistema</p>
        {people.length ? (
          <ul className="space-y-2.5">
            {people.map((p) => (
              <li key={p.userId ?? "support"}>
                <button onClick={() => p.userId && onPickUser(p.userId)} className="w-full text-left" disabled={!p.userId}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="truncate text-stone-700">{p.name ?? "Suporte / sistema"}</span>
                    <span className="font-medium text-stone-900 tabular-nums">{p.count}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-stone-100"><div className="h-full rounded-full bg-brand-500" style={{ width: `${top ? (p.count / top) * 100 : 0}%` }} /></div>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-stone-400">Ninguém alterou nada no período.</p>
        )}
      </Card>
    </div>
  );
}

function Entry({ e }: { e: AuditEntry }) {
  const [open, setOpen] = useState(false);
  const style = ACTION_STYLE[e.action] ?? { icon: Pencil, tone: "bg-stone-100 text-stone-600", verb: e.action };
  const Icon = style.icon;
  const actor = actorOf(e);
  const d = e.details ?? {};
  const ctx = d.context;
  const browser = browserOf(ctx?.userAgent);
  const ent = e.entityType ? ENTITY[e.entityType] : undefined;
  const rows = diffRows(e);
  const expandable = rows.length > 0;

  return (
    <div>
      <button onClick={() => expandable && setOpen((o) => !o)} className={cn("flex w-full items-start gap-3 px-4 py-3 text-left sm:px-5", expandable && "hover:bg-stone-50/70")} aria-expanded={expandable ? open : undefined}>
        <div className={cn("mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", style.tone)}><Icon className="h-4 w-4" /></div>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-stone-700">
            <strong className="font-semibold text-stone-900">{actor.name}</strong> {sentence(e)}
            {d.label && e.action !== "register" && <> <strong className="font-medium text-stone-900">{d.label}</strong></>}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500">
            <span>{formatTime(e.createdAt)}</span>
            {ent && <Badge tone="neutral">{ent.label}</Badge>}
            {actor.support && <Badge tone="blue">Suporte</Badge>}
            {actor.role && !actor.support && <span>{ROLE_LABEL[actor.role]}</span>}
            {(ctx?.ip || browser) && (
              <span className="inline-flex items-center gap-1" title={ctx?.userAgent ?? undefined}><Globe className="h-3 w-3" /> {[browser, ctx?.ip].filter(Boolean).join(" · ")}</span>
            )}
            {e.action === "update" && d.changed?.length ? <span>{d.changed.length} {d.changed.length === 1 ? "campo" : "campos"}: {d.changed.map((k) => FIELD[k] ?? k).join(", ")}</span> : null}
          </div>
        </div>
        {expandable && <ChevronDown className={cn("mt-2 h-4 w-4 shrink-0 text-stone-400 transition-transform", open && "rotate-180")} />}
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="px-4 pb-4 sm:pr-5 sm:pl-17">
              <div className="scrollbar-thin overflow-x-auto rounded-xl border border-stone-100">
                <table className="w-full min-w-[420px] text-sm">
                  <thead className="bg-stone-50 text-left text-xs text-stone-500">
                    <tr>
                      <th className="px-3 py-2 font-medium">Campo</th>
                      {rows.some((r) => r.before !== undefined) && <th className="px-3 py-2 font-medium">Antes</th>}
                      {rows.some((r) => r.after !== undefined) && <th className="px-3 py-2 font-medium">{e.action === "delete" ? "Valor" : "Depois"}</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {rows.map((r) => (
                      <tr key={r.key} className={cn(r.changed && "bg-amber-50/40")}>
                        <td className="px-3 py-2 font-medium whitespace-nowrap text-stone-600">{r.label}</td>
                        {rows.some((x) => x.before !== undefined) && <td className={cn("px-3 py-2 break-words text-stone-500", r.changed && "line-through decoration-red-300")}>{r.before !== undefined ? formatValue(r.key, r.before) : ""}</td>}
                        {rows.some((x) => x.after !== undefined) && <td className={cn("px-3 py-2 break-words text-stone-800", r.changed && "font-medium")}>{r.after !== undefined ? formatValue(r.key, r.after) : ""}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-xs text-stone-400">{formatDate(e.createdAt, { day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" })}{e.entityId ? ` · registro ${e.entityId.slice(0, 8)}` : ""}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Linhas da tabela antes/depois. Em alterações mostra só o que mudou. */
function diffRows(e: AuditEntry) {
  const d = e.details ?? {};
  const before = d.before ?? undefined;
  // Exclusões guardam os dados em "before"; criações em "after".
  const after = e.action === "delete" ? d.before : d.after;
  const isDelete = e.action === "delete";
  const keys = new Set<string>();
  if (e.action === "update" || e.action.startsWith("license_")) {
    const changed = d.changed?.length ? d.changed : Object.keys({ ...before, ...d.after });
    changed.forEach((k) => keys.add(k));
  } else {
    Object.keys({ ...after }).forEach((k) => keys.add(k));
  }
  const rows: { key: string; label: string; before?: unknown; after?: unknown; changed: boolean }[] = [];
  for (const k of keys) {
    if (HIDDEN.has(k)) continue;
    const showBefore = !isDelete && before && (e.action === "update" || e.action.startsWith("license_"));
    rows.push({
      key: k,
      label: FIELD[k] ?? k,
      before: showBefore ? (before[k] ?? null) : undefined,
      after: after ? (after[k] ?? null) : undefined,
      changed: !!showBefore,
    });
  }
  return rows;
}
