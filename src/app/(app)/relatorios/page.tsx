"use client";

import { motion } from "motion/react";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  BarChart3,
  CalendarCheck2,
  CalendarX2,
  Clock3,
  Download,
  MessageCircle,
  Printer,
  Receipt,
  Scissors,
  TrendingDown,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { useMemo, useState } from "react";
import { RequirePermission } from "@/components/auth/require-permission";
import { BarChart, HBars } from "@/components/charts/bar-chart";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Badge, Card, EmptyState, ErrorState, PageHeader, Segmented } from "@/components/ui/misc";
import { Skeleton, SkeletonCards } from "@/components/ui/skeleton";
import { reportsApi, type Report, type ReportPeriod } from "@/lib/api/reports";
import { centsCell, downloadCsv } from "@/lib/csv";
import { useResource } from "@/lib/hooks";
import { PAYMENT, STATUS } from "@/lib/labels";
import { addDays, cn, formatCurrency, formatDate, startOfDay, toDateInput, whatsappLink } from "@/lib/utils";

export default function ReportsPage() {
  return (
    <RequirePermission permission="reports.view">
      <Reports />
    </RequirePermission>
  );
}

type PeriodKey = "month" | "last" | "7d" | "30d" | "year" | "custom";
/** Limite da API para um relatório (dois anos). */
const MAX_DAYS = 731;

type Tab = "overview" | "finance" | "appointments" | "services" | "clients";

function periodFor(key: PeriodKey, custom: { from: string; to: string }): ReportPeriod {
  const now = new Date();
  const today = startOfDay(now);
  const y = now.getFullYear();
  const m = now.getMonth();
  const range = (a: Date, b: Date) => ({ from: a.toISOString(), to: b.toISOString() });
  switch (key) {
    case "last":
      return range(new Date(y, m - 1, 1), new Date(y, m, 1));
    case "7d":
      return range(addDays(today, -6), addDays(today, 1));
    case "30d":
      return range(addDays(today, -29), addDays(today, 1));
    case "year":
      return range(new Date(y, 0, 1), new Date(y + 1, 0, 1));
    case "custom": {
      const [fy, fm, fd] = custom.from.split("-").map(Number);
      const [ty, tm, td] = custom.to.split("-").map(Number);
      return range(new Date(fy, fm - 1, fd), new Date(ty, tm - 1, td + 1));
    }
    default:
      return range(new Date(y, m, 1), new Date(y, m + 1, 1));
  }
}

const pct = (n: number) => `${(n * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
const int = (n: number) => Math.round(n).toLocaleString("pt-BR");
const money = (n: number) => formatCurrency(Math.round(n));
const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const hoursOf = (min: number) => `${Math.floor(min / 60)}h${String(min % 60).padStart(2, "0")}`;

function pointLabel(key: string, granularity: "day" | "month") {
  if (granularity === "month") return new Date(`${key}-15T12:00:00`).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" }).replace(".", "");
  return new Date(`${key}T12:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}
function pointTitle(key: string, granularity: "day" | "month") {
  if (granularity === "month") return new Date(`${key}-15T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  return new Date(`${key}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
}

function Reports() {
  const [periodKey, setPeriodKey] = useState<PeriodKey>("month");
  const [custom, setCustom] = useState(() => ({ from: toDateInput(addDays(new Date(), -29)), to: toDateInput(new Date()) }));
  const [tab, setTab] = useState<Tab>("overview");
  const ordered = !!custom.from && !!custom.to && custom.from <= custom.to;
  const tooLong = ordered && (Date.parse(custom.to) - Date.parse(custom.from)) / 86_400_000 + 1 > MAX_DAYS;
  const customValid = ordered && !tooLong;
  const period = useMemo(() => periodFor(periodKey === "custom" && !customValid ? "30d" : periodKey, custom), [periodKey, custom, customValid]);
  const { data, loading, error, reload } = useResource(() => reportsApi.get(period), [period.from, period.to]);

  return (
    <>
      <PageHeader
        icon={<BarChart3 className="h-6 w-6" />}
        title="Relatórios"
        description="Como o negócio está indo: dinheiro, agenda, serviços, equipe e clientes."
        actions={
          data && (
            <>
              <Button variant="outline" onClick={() => exportAll(data)}><Download className="h-4 w-4" /> Exportar planilha</Button>
              <Button variant="outline" onClick={() => window.print()} className="print:hidden"><Printer className="h-4 w-4" /> Imprimir</Button>
            </>
          )
        }
      />

      <Card className="mb-5 p-4 print:hidden">
        <div className="scrollbar-thin overflow-x-auto">
          <Segmented
            id="report-period"
            value={periodKey}
            onChange={setPeriodKey}
            options={[
              { value: "month", label: "Este mês" },
              { value: "last", label: "Mês passado" },
              { value: "7d", label: "7 dias" },
              { value: "30d", label: "30 dias" },
              { value: "year", label: "Este ano" },
              { value: "custom", label: "Personalizado" },
            ]}
          />
        </div>
        {periodKey === "custom" && (
          <div className="mt-4 grid max-w-md grid-cols-2 gap-3">
            <Input label="De" type="date" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
            <Input label="Até" type="date" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} error={!ordered ? "Data final antes da inicial." : tooLong ? `Escolha um período de até ${MAX_DAYS} dias.` : undefined} />
          </div>
        )}
        {periodKey === "custom" && !customValid && <p className="mt-3 text-sm text-amber-700">Enquanto o período não é válido, os números abaixo são dos últimos 30 dias.</p>}
        {data && (
          <p className="mt-3 text-sm text-stone-500">
            {formatDate(`${data.period.first}T12:00:00`)} a {formatDate(`${data.period.last}T12:00:00`)} · comparando com {formatDate(`${data.previousPeriod.first}T12:00:00`)} a {formatDate(`${data.previousPeriod.last}T12:00:00`)}
          </p>
        )}
      </Card>

      <div className="scrollbar-thin mb-5 overflow-x-auto print:hidden">
        <Segmented
          id="report-tab"
          value={tab}
          onChange={setTab}
          options={[
            { value: "overview", label: "Visão geral", icon: <BarChart3 /> },
            { value: "finance", label: "Financeiro", icon: <Wallet /> },
            { value: "appointments", label: "Atendimentos", icon: <CalendarCheck2 /> },
            { value: "services", label: "Serviços e equipe", icon: <Scissors /> },
            { value: "clients", label: "Clientes", icon: <Users /> },
          ]}
        />
      </div>

      {loading ? (
        <div className="space-y-5">
          <SkeletonCards count={8} />
          <Skeleton className="h-72 w-full rounded-2xl" />
        </div>
      ) : error ? (
        <Card><ErrorState message={error} onRetry={() => reload()} /></Card>
      ) : data ? (
        <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          {tab === "overview" && <Overview r={data} />}
          {tab === "finance" && <Finance r={data} />}
          {tab === "appointments" && <Appointments r={data} />}
          {tab === "services" && <ServicesAndTeam r={data} />}
          {tab === "clients" && <Clients r={data} />}
        </motion.div>
      ) : null}
    </>
  );
}

/* ---------- blocos ---------- */

function Delta({ current, previous, invert }: { current: number; previous: number; invert?: boolean }) {
  if (!previous && !current) return <span className="text-xs text-stone-400">sem movimento</span>;
  if (!previous) return <Badge tone="blue">novo</Badge>;
  const change = (current - previous) / Math.abs(previous);
  const good = invert ? change <= 0 : change >= 0;
  const Icon = change >= 0 ? TrendingUp : TrendingDown;
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs font-medium", Math.abs(change) < 0.005 ? "text-stone-400" : good ? "text-emerald-600" : "text-red-600")} title="Comparado ao período anterior">
      <Icon className="h-3.5 w-3.5" /> {change >= 0 ? "+" : ""}{pct(change)}
    </span>
  );
}

function Kpi({ label, value, format, previous, invert, icon: Icon, tone, hint, i = 0 }: { label: string; value: number; format: (n: number) => string; previous?: number; invert?: boolean; icon: React.ElementType; tone: string; hint?: string; i?: number }) {
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
      <Card className="h-full p-4 sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <div className={cn("flex h-9 w-9 items-center justify-center rounded-xl", tone)}><Icon className="h-[18px] w-[18px]" /></div>
          {previous !== undefined && <Delta current={value} previous={previous} invert={invert} />}
        </div>
        <p className="mt-3 text-sm text-stone-500">{label}</p>
        <p className="mt-0.5 font-display text-lg font-semibold whitespace-nowrap text-stone-900 sm:text-2xl">{format(value)}</p>
        {hint && <p className="mt-0.5 text-xs text-stone-400">{hint}</p>}
      </Card>
    </motion.div>
  );
}

function Section({ title, subtitle, children, className, action }: { title: string; subtitle?: string; children: React.ReactNode; className?: string; action?: React.ReactNode }) {
  return (
    <Card className={cn("p-5 break-inside-avoid", className)}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-stone-900">{title}</h3>
          {subtitle && <p className="text-sm text-stone-500">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </Card>
  );
}

const Grid = ({ children, cols = "xl:grid-cols-4" }: { children: React.ReactNode; cols?: string }) => <div className={cn("grid grid-cols-2 gap-3 sm:gap-4", cols)}>{children}</div>;

function CsvButton({ onClick }: { onClick: () => void }) {
  return <Button size="sm" variant="ghost" onClick={onClick} className="print:hidden"><Download className="h-4 w-4" /> CSV</Button>;
}

function CashChart({ r }: { r: Report }) {
  const g = r.series.granularity;
  return (
    <BarChart
      series={[{ label: "Entradas", color: "bg-income" }, { label: "Saídas", color: "bg-expense" }]}
      points={r.series.points.map((p) => ({ label: pointLabel(p.key, g), title: pointTitle(p.key, g), values: [p.incomeCents, p.expenseCents] }))}
      format={money}
    />
  );
}

/* ---------- abas ---------- */

function Overview({ r }: { r: Report }) {
  const f = r.finance;
  const a = r.appointments;
  const attendance = 1 - a.noShowRate;
  return (
    <div className="space-y-5">
      <Grid>
        <Kpi i={0} label="Faturamento" value={f.incomeCents} previous={f.previous.incomeCents} format={money} icon={ArrowUpCircle} tone="bg-sky-50 text-income" />
        <Kpi i={1} label="Despesas" value={f.expenseCents} previous={f.previous.expenseCents} invert format={money} icon={ArrowDownCircle} tone="bg-orange-50 text-expense" />
        <Kpi i={2} label="Lucro" value={f.balanceCents} previous={f.previous.balanceCents} format={money} icon={Wallet} tone={f.balanceCents >= 0 ? "bg-emerald-50 text-emerald-600" : "bg-red-50 text-red-600"} />
        <Kpi i={3} label="A receber" value={f.pendingIncomeCents} format={money} icon={Clock3} tone="bg-amber-50 text-amber-600" hint={f.pendingExpenseCents ? `${money(f.pendingExpenseCents)} a pagar` : undefined} />
        <Kpi i={4} label="Atendimentos concluídos" value={a.completed} previous={a.previous.completed} format={int} icon={CalendarCheck2} tone="bg-brand-50 text-brand-700" hint={`${int(a.total)} marcados no período`} />
        <Kpi i={5} label="Ticket médio" value={a.averageTicketCents} previous={a.previous.averageTicketCents} format={money} icon={Receipt} tone="bg-violet-50 text-violet-600" />
        <Kpi i={6} label="Novos clientes" value={r.clients.newInPeriod} previous={r.clients.newInPreviousPeriod} format={int} icon={UserPlus} tone="bg-emerald-50 text-emerald-600" />
        <Kpi i={7} label="Comparecimento" value={a.total ? attendance : 0} format={pct} icon={CalendarX2} tone="bg-rose-50 text-rose-600" hint={`${int(a.byStatus.no_show)} faltas · ${int(a.byStatus.cancelled)} cancelados`} />
      </Grid>
      <div className="grid gap-5 xl:grid-cols-3 [&>*]:min-w-0">
        <Section className="xl:col-span-2" title="Entradas e saídas" subtitle={r.series.granularity === "month" ? "Por mês" : "Por dia"}>
          <CashChart r={r} />
        </Section>
        <Section title="Serviços que mais faturam">
          <HBars items={r.services.slice(0, 6).map((s) => ({ label: s.name, value: s.revenueCents, hint: `${s.completed}x` }))} format={money} empty="Nenhum atendimento concluído no período." />
        </Section>
      </div>
      <div className="grid gap-5 xl:grid-cols-2 [&>*]:min-w-0">
        <Section title="Atendimentos no período" subtitle="Marcados × concluídos">
          <BarChart
            series={[{ label: "Marcados", color: "bg-brand-200" }, { label: "Concluídos", color: "bg-brand-600" }]}
            points={r.series.points.map((p) => ({ label: pointLabel(p.key, r.series.granularity), title: pointTitle(p.key, r.series.granularity), values: [p.appointments, p.completed] }))}
            format={int}
            height="h-44"
          />
        </Section>
        <Section title="Desempenho da equipe" subtitle="Faturamento por profissional">
          <HBars items={r.professionals.map((p) => ({ label: p.name, value: p.revenueCents, hint: `${p.completed} atend.` }))} format={money} color="bg-emerald-500" empty="Sem atendimentos no período." />
        </Section>
      </div>
    </div>
  );
}

function Finance({ r }: { r: Report }) {
  const f = r.finance;
  const exportSeries = () =>
    downloadCsv(`financeiro-${r.period.first}-a-${r.period.last}.csv`, [
      [r.series.granularity === "month" ? "Mês" : "Dia", "Entradas (R$)", "Saídas (R$)", "Saldo (R$)"],
      ...r.series.points.map((p) => [p.key, centsCell(p.incomeCents), centsCell(p.expenseCents), centsCell(p.incomeCents - p.expenseCents)]),
    ]);
  const margin = f.incomeCents ? f.balanceCents / f.incomeCents : 0;
  return (
    <div className="space-y-5">
      <Grid cols="xl:grid-cols-3">
        <Kpi i={0} label="Entradas recebidas" value={f.incomeCents} previous={f.previous.incomeCents} format={money} icon={ArrowUpCircle} tone="bg-sky-50 text-income" />
        <Kpi i={1} label="Saídas pagas" value={f.expenseCents} previous={f.previous.expenseCents} invert format={money} icon={ArrowDownCircle} tone="bg-orange-50 text-expense" />
        <Kpi i={2} label="Saldo" value={f.balanceCents} previous={f.previous.balanceCents} format={money} icon={Wallet} tone="bg-emerald-50 text-emerald-600" hint={f.incomeCents ? `Margem de ${pct(margin)}` : undefined} />
        <Kpi i={3} label="A receber" value={f.pendingIncomeCents} format={money} icon={Clock3} tone="bg-amber-50 text-amber-600" />
        <Kpi i={4} label="A pagar" value={f.pendingExpenseCents} format={money} icon={Clock3} tone="bg-red-50 text-red-600" />
        <Kpi i={5} label="Saldo previsto" value={f.balanceCents + f.pendingIncomeCents - f.pendingExpenseCents} format={money} icon={TrendingUp} tone="bg-violet-50 text-violet-600" hint="Saldo + a receber − a pagar" />
      </Grid>
      <Section title="Fluxo de caixa" subtitle={r.series.granularity === "month" ? "Por mês" : "Por dia"} action={<CsvButton onClick={exportSeries} />}>
        <CashChart r={r} />
      </Section>
      <div className="grid gap-5 lg:grid-cols-3 [&>*]:min-w-0">
        <Section title="Entradas por categoria">
          <HBars items={f.incomeByCategory.map((c) => ({ label: c.category, value: c.amountCents, hint: `${c.count}x` }))} format={money} color="bg-income" />
        </Section>
        <Section title="Saídas por categoria">
          <HBars items={f.expenseByCategory.map((c) => ({ label: c.category, value: c.amountCents, hint: `${c.count}x` }))} format={money} color="bg-expense" />
        </Section>
        <Section title="Formas de pagamento" subtitle="Entradas recebidas">
          <HBars items={f.byPaymentMethod.map((m) => ({ label: PAYMENT[m.method] ?? m.method, value: m.amountCents, hint: `${m.count}x` }))} format={money} color="bg-violet-500" />
        </Section>
      </div>
    </div>
  );
}

function Appointments({ r }: { r: Report }) {
  const a = r.appointments;
  const statusOrder = ["completed", "confirmed", "scheduled", "no_show", "cancelled"] as const;
  const statusColor: Record<string, string> = { completed: "bg-emerald-500", confirmed: "bg-brand-500", scheduled: "bg-sky-400", no_show: "bg-red-500", cancelled: "bg-stone-300" };
  return (
    <div className="space-y-5">
      <Grid>
        <Kpi i={0} label="Marcados" value={a.total} previous={a.previous.total} format={int} icon={CalendarCheck2} tone="bg-sky-50 text-sky-700" />
        <Kpi i={1} label="Concluídos" value={a.completed} previous={a.previous.completed} format={int} icon={CalendarCheck2} tone="bg-emerald-50 text-emerald-600" hint={`${pct(a.completionRate)} dos marcados`} />
        <Kpi i={2} label="Faturado na agenda" value={a.realizedCents} previous={a.previous.realizedCents} format={money} icon={Wallet} tone="bg-brand-50 text-brand-700" />
        <Kpi i={3} label="Ticket médio" value={a.averageTicketCents} previous={a.previous.averageTicketCents} format={money} icon={Receipt} tone="bg-violet-50 text-violet-600" />
        <Kpi i={4} label="Ainda a realizar" value={a.forecastCents} format={money} icon={Clock3} tone="bg-amber-50 text-amber-600" hint={`${int(a.byStatus.scheduled + a.byStatus.confirmed)} horários`} />
        <Kpi i={5} label="Não compareceram" value={a.byStatus.no_show} format={int} icon={CalendarX2} tone="bg-red-50 text-red-600" hint={pct(a.noShowRate)} />
        <Kpi i={6} label="Cancelados" value={a.byStatus.cancelled} format={int} icon={CalendarX2} tone="bg-stone-100 text-stone-600" hint={pct(a.cancellationRate)} />
        <Kpi i={7} label="Perdido em faltas e cancelamentos" value={a.lostCents} format={money} icon={TrendingDown} tone="bg-red-50 text-red-600" />
      </Grid>
      <Section title="Situação dos horários">
        {a.total ? (
          <>
            <div className="flex h-4 overflow-hidden rounded-full bg-stone-100">
              {statusOrder.map((s) => a.byStatus[s] > 0 && <motion.div key={s} className={statusColor[s]} initial={{ width: 0 }} animate={{ width: `${(a.byStatus[s] / a.total) * 100}%` }} title={`${STATUS[s].label}: ${a.byStatus[s]}`} />)}
            </div>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
              {statusOrder.map((s) => (
                <span key={s} className="flex items-center gap-1.5 text-stone-600"><span className={cn("h-2.5 w-2.5 rounded-sm", statusColor[s])} /> {STATUS[s].label} <strong className="text-stone-900">{a.byStatus[s]}</strong></span>
              ))}
            </div>
          </>
        ) : (
          <p className="py-4 text-center text-sm text-stone-400">Nenhum horário marcado no período.</p>
        )}
      </Section>
      <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
        <Section title="Dias da semana mais movimentados" subtitle="Horários (sem cancelados)">
          <BarChart series={[{ label: "Horários", color: "bg-brand-500" }]} points={a.byWeekday.map((w) => ({ label: WEEKDAYS[w.weekday], values: [w.count] }))} format={int} height="h-44" />
        </Section>
        <Section title="Horários de pico" subtitle="Atendimentos por hora de início">
          {a.byHour.length ? (
            <BarChart series={[{ label: "Horários", color: "bg-amber-500" }]} points={a.byHour.map((h) => ({ label: `${h.hour}h`, title: `${h.hour}h às ${h.hour + 1}h`, values: [h.count] }))} format={int} height="h-44" />
          ) : (
            <p className="py-10 text-center text-sm text-stone-400">Sem dados no período.</p>
          )}
        </Section>
      </div>
    </div>
  );
}

function Table({ head, rows, empty }: { head: { label: string; right?: boolean }[]; rows: React.ReactNode[][]; empty: string }) {
  if (!rows.length) return <p className="py-6 text-center text-sm text-stone-400">{empty}</p>;
  return (
    <div className="scrollbar-thin -mx-5 overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-stone-100 text-left text-xs tracking-wide text-stone-500 uppercase">
            {head.map((h) => <th key={h.label} className={cn("px-5 py-2 font-medium", h.right && "text-right")}>{h.label}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100">
          {rows.map((r, i) => (
            <tr key={i} className="hover:bg-stone-50/60">
              {r.map((c, j) => <td key={j} className={cn("px-5 py-2.5 text-stone-700", head[j]?.right && "text-right tabular-nums")}>{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ShareBar({ share }: { share: number }) {
  return (
    <span className="flex items-center justify-end gap-2">
      <span className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-stone-100 sm:block"><span className="block h-full rounded-full bg-brand-500" style={{ width: `${share * 100}%` }} /></span>
      {pct(share)}
    </span>
  );
}

function ServicesAndTeam({ r }: { r: Report }) {
  const exportServices = () =>
    downloadCsv(`servicos-${r.period.first}-a-${r.period.last}.csv`, [
      ["Serviço", "Horários", "Concluídos", "Faturamento (R$)", "Ticket médio (R$)", "% do faturamento"],
      ...r.services.map((s) => [s.name, s.count, s.completed, centsCell(s.revenueCents), centsCell(s.averageTicketCents), (s.share * 100).toFixed(1).replace(".", ",")]),
    ]);
  const exportTeam = () =>
    downloadCsv(`equipe-${r.period.first}-a-${r.period.last}.csv`, [
      ["Profissional", "Horários", "Concluídos", "Faltas", "Cancelados", "Taxa de conclusão", "Horas atendidas", "Faturamento (R$)", "Ticket médio (R$)"],
      ...r.professionals.map((p) => [p.name, p.total, p.completed, p.noShow, p.cancelled, (p.completionRate * 100).toFixed(1).replace(".", ","), hoursOf(p.minutesWorked), centsCell(p.revenueCents), centsCell(p.averageTicketCents)]),
    ]);
  return (
    <div className="space-y-5">
      <Section title="Ranking de serviços" subtitle="Ordenado por faturamento" action={<CsvButton onClick={exportServices} />}>
        <Table
          head={[{ label: "Serviço" }, { label: "Horários", right: true }, { label: "Concluídos", right: true }, { label: "Faturamento", right: true }, { label: "Ticket médio", right: true }, { label: "% do total", right: true }]}
          rows={r.services.map((s, i) => [<span key="n" className="font-medium text-stone-900">{i + 1}. {s.name}</span>, int(s.count), int(s.completed), money(s.revenueCents), money(s.averageTicketCents), <ShareBar key="s" share={s.share} />])}
          empty="Nenhum serviço realizado no período."
        />
      </Section>
      <Section title="Desempenho por profissional" action={<CsvButton onClick={exportTeam} />}>
        <Table
          head={[{ label: "Profissional" }, { label: "Horários", right: true }, { label: "Concluídos", right: true }, { label: "Faltas", right: true }, { label: "Cancelados", right: true }, { label: "Conclusão", right: true }, { label: "Horas", right: true }, { label: "Faturamento", right: true }, { label: "Ticket médio", right: true }]}
          rows={r.professionals.map((p) => [<span key="n" className="font-medium text-stone-900">{p.name}</span>, int(p.total), int(p.completed), int(p.noShow), int(p.cancelled), pct(p.completionRate), hoursOf(p.minutesWorked), money(p.revenueCents), money(p.averageTicketCents)])}
          empty="Nenhum atendimento no período."
        />
      </Section>
    </div>
  );
}

function Clients({ r }: { r: Report }) {
  const c = r.clients;
  const exportTop = () =>
    downloadCsv(`melhores-clientes-${r.period.first}-a-${r.period.last}.csv`, [
      ["Cliente", "Visitas", "Gasto (R$)", "Última visita"],
      ...c.top.map((t) => [t.name, t.visits, centsCell(t.revenueCents), t.lastVisit ? formatDate(t.lastVisit) : ""]),
    ]);
  const exportInactive = () =>
    downloadCsv(`clientes-sumidos.csv`, [
      ["Cliente", "Telefone", "Última visita", "Dias sem vir", "Visitas no total"],
      ...c.inactive.map((t) => [t.name, t.phone ?? "", formatDate(t.lastVisit), t.daysAway, t.visits]),
    ]);
  return (
    <div className="space-y-5">
      <Grid cols="xl:grid-cols-3">
        <Kpi i={0} label="Clientes cadastrados" value={c.total} format={int} icon={Users} tone="bg-brand-50 text-brand-700" hint={c.neverAttended ? `${int(c.neverAttended)} nunca atendidos` : undefined} />
        <Kpi i={1} label="Novos no período" value={c.newInPeriod} previous={c.newInPreviousPeriod} format={int} icon={UserPlus} tone="bg-emerald-50 text-emerald-600" />
        <Kpi i={2} label="Atendidos no período" value={c.attended} format={int} icon={CalendarCheck2} tone="bg-sky-50 text-sky-700" />
        <Kpi i={3} label="Voltaram" value={c.returning} format={int} icon={TrendingUp} tone="bg-violet-50 text-violet-600" hint={c.attended ? `${pct(c.returning / c.attended)} dos atendidos` : undefined} />
        <Kpi i={4} label="Primeira visita" value={c.firstTime} format={int} icon={UserPlus} tone="bg-amber-50 text-amber-600" />
        <Kpi i={5} label={`Sumidos há ${c.inactiveDays}+ dias`} value={c.inactive.length} format={int} icon={CalendarX2} tone="bg-red-50 text-red-600" hint={c.inactive.length >= 30 ? "mostrando os 30 mais antigos" : undefined} />
      </Grid>
      <div className="grid gap-5 xl:grid-cols-2 [&>*]:min-w-0">
        <Section title="Melhores clientes" subtitle="Quem mais gastou no período" action={<CsvButton onClick={exportTop} />}>
          <Table
            head={[{ label: "Cliente" }, { label: "Visitas", right: true }, { label: "Gasto", right: true }, { label: "Última visita", right: true }]}
            rows={c.top.map((t, i) => [<span key="n" className="font-medium text-stone-900">{i + 1}. {t.name}</span>, int(t.visits), money(t.revenueCents), t.lastVisit ? formatDate(t.lastVisit, { day: "2-digit", month: "short" }) : "—"])}
            empty="Nenhum atendimento concluído no período."
          />
        </Section>
        <Section title="Clientes para chamar de volta" subtitle={`Sem atendimento há mais de ${c.inactiveDays} dias`} action={<CsvButton onClick={exportInactive} />}>
          {c.inactive.length ? (
            <ul className="-mx-5 divide-y divide-stone-100">
              {c.inactive.map((t) => (
                <li key={t.clientId} className="flex items-center gap-3 px-5 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-stone-900">{t.name}</p>
                    <p className="text-xs text-stone-500">Última visita {formatDate(t.lastVisit, { day: "2-digit", month: "short", year: "numeric" })} · {t.daysAway} dias · {t.visits} {t.visits === 1 ? "visita" : "visitas"}</p>
                  </div>
                  {t.phone && (
                    <a href={`${whatsappLink(t.phone)}?text=${encodeURIComponent(`Olá, ${t.name.split(" ")[0]}! Estamos com saudade. Que tal agendar um horário?`)}`} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-emerald-700 hover:bg-emerald-50 print:hidden">
                      <MessageCircle className="h-4 w-4" /> Chamar
                    </a>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={<Users />} title="Ninguém sumido" description="Todos os clientes com histórico vieram nos últimos meses." />
          )}
        </Section>
      </div>
    </div>
  );
}

/** Planilha única com todas as seções do relatório. */
function exportAll(r: Report) {
  const f = r.finance;
  const a = r.appointments;
  const blank: string[] = [];
  downloadCsv(`relatorio-${r.period.first}-a-${r.period.last}.csv`, [
    ["Relatório", `${r.period.first} a ${r.period.last}`],
    blank,
    ["RESUMO", "Período", "Período anterior"],
    ["Entradas (R$)", centsCell(f.incomeCents), centsCell(f.previous.incomeCents)],
    ["Saídas (R$)", centsCell(f.expenseCents), centsCell(f.previous.expenseCents)],
    ["Saldo (R$)", centsCell(f.balanceCents), centsCell(f.previous.balanceCents)],
    ["A receber (R$)", centsCell(f.pendingIncomeCents)],
    ["A pagar (R$)", centsCell(f.pendingExpenseCents)],
    ["Horários marcados", a.total, a.previous.total],
    ["Atendimentos concluídos", a.completed, a.previous.completed],
    ["Ticket médio (R$)", centsCell(a.averageTicketCents), centsCell(a.previous.averageTicketCents)],
    ["Não compareceram", a.byStatus.no_show],
    ["Cancelados", a.byStatus.cancelled],
    ["Novos clientes", r.clients.newInPeriod, r.clients.newInPreviousPeriod],
    blank,
    ["FLUXO DE CAIXA", "Entradas (R$)", "Saídas (R$)", "Saldo (R$)"],
    ...r.series.points.map((p) => [p.key, centsCell(p.incomeCents), centsCell(p.expenseCents), centsCell(p.incomeCents - p.expenseCents)]),
    blank,
    ["ENTRADAS POR CATEGORIA", "Valor (R$)", "Lançamentos"],
    ...f.incomeByCategory.map((c) => [c.category, centsCell(c.amountCents), c.count]),
    blank,
    ["SAÍDAS POR CATEGORIA", "Valor (R$)", "Lançamentos"],
    ...f.expenseByCategory.map((c) => [c.category, centsCell(c.amountCents), c.count]),
    blank,
    ["FORMAS DE PAGAMENTO", "Valor (R$)", "Lançamentos"],
    ...f.byPaymentMethod.map((m) => [PAYMENT[m.method] ?? m.method, centsCell(m.amountCents), m.count]),
    blank,
    ["SERVIÇOS", "Horários", "Concluídos", "Faturamento (R$)", "Ticket médio (R$)"],
    ...r.services.map((s) => [s.name, s.count, s.completed, centsCell(s.revenueCents), centsCell(s.averageTicketCents)]),
    blank,
    ["PROFISSIONAIS", "Horários", "Concluídos", "Faltas", "Cancelados", "Horas", "Faturamento (R$)"],
    ...r.professionals.map((p) => [p.name, p.total, p.completed, p.noShow, p.cancelled, hoursOf(p.minutesWorked), centsCell(p.revenueCents)]),
    blank,
    ["MELHORES CLIENTES", "Visitas", "Gasto (R$)"],
    ...r.clients.top.map((t) => [t.name, t.visits, centsCell(t.revenueCents)]),
    blank,
    ["CLIENTES SUMIDOS", "Telefone", "Dias sem vir"],
    ...r.clients.inactive.map((t) => [t.name, t.phone ?? "", t.daysAway]),
  ]);
}
