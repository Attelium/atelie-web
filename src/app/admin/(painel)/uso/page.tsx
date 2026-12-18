"use client";

import { motion } from "motion/react";
import { AlertTriangle, ArrowRight, Building2, CircleDollarSign, LogIn, Repeat, TrendingUp, UserMinus, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { BarChart, HBars } from "@/components/charts/bar-chart";
import { Select } from "@/components/ui/field";
import { Card, ErrorState, PageHeader, Segmented } from "@/components/ui/misc";
import { Skeleton, SkeletonCards } from "@/components/ui/skeleton";
import { adminMetricsApi, type UsageGroupBy, type UsageMetric, type UsageOverview } from "@/lib/api/admin-metrics";
import { useResource } from "@/lib/hooks";
import { addDays, cn, formatCurrency, shortDay, toDateInput } from "@/lib/utils";

type Range = "7" | "30" | "90";

const nf = new Intl.NumberFormat("pt-BR");
const pct = (n: number | null | undefined) => (n == null ? "—" : `${Math.round(n * 100)}%`);

const METRICS: { value: UsageMetric; label: string; money?: boolean }[] = [
  { value: "mrr", label: "Receita mensal (MRR)", money: true },
  { value: "activeBusinesses", label: "Empresas ativas" },
  { value: "activeUsers", label: "Usuários ativos" },
  { value: "logins", label: "Entradas (logins)" },
  { value: "appointmentsCreated", label: "Agendamentos criados" },
  { value: "appointmentsCompleted", label: "Agendamentos concluídos" },
  { value: "transactions", label: "Lançamentos financeiros" },
  { value: "income", label: "Receitas lançadas", money: true },
  { value: "expense", label: "Despesas lançadas", money: true },
  { value: "requests", label: "Requisições à API" },
  { value: "errors", label: "Erros da API" },
];

const ENTITY: Record<string, string> = {
  client: "Clientes",
  clients: "Clientes",
  appointment: "Agenda",
  appointments: "Agenda",
  transaction: "Financeiro",
  transactions: "Financeiro",
  service: "Serviços",
  services: "Serviços",
  user: "Equipe",
  users: "Equipe",
  recurring: "Contas recorrentes",
  business: "Empresa",
  session: "Sessões",
  migration: "Importação V3",
};

export default function AdminUsagePage() {
  const [range, setRange] = useState<Range>("30");
  const [metric, setMetric] = useState<UsageMetric>("logins");
  const [groupBy, setGroupBy] = useState<UsageGroupBy>("day");

  const period = () => {
    const to = new Date();
    return { from: toDateInput(addDays(to, -(Number(range) - 1))), to: toDateInput(to) };
  };

  const overview = useResource(() => adminMetricsApi.usageOverview(period()), [range]);
  const series = useResource(() => adminMetricsApi.usageSeries({ ...period(), metric, groupBy }), [range, metric, groupBy]);
  const meta = METRICS.find((m) => m.value === metric)!;
  const fmt = (n: number) => (meta.money ? formatCurrency(n) : nf.format(Math.round(n * 10) / 10));

  return (
    <>
      <PageHeader
        icon={<TrendingUp className="h-6 w-6" />}
        title="Uso do produto"
        description="Receita, engajamento e adoção das empresas que usam o sistema."
        actions={
          <Segmented<Range>
            id="usage-range"
            value={range}
            onChange={setRange}
            options={[{ value: "7", label: "7 dias" }, { value: "30", label: "30 dias" }, { value: "90", label: "90 dias" }]}
          />
        }
      />

      {overview.loading && !overview.data ? (
        <SkeletonCards count={8} />
      ) : overview.error || !overview.data ? (
        <Card><ErrorState message={overview.error ?? "Erro ao carregar"} onRetry={() => overview.reload()} /></Card>
      ) : (
        <div className={cn("space-y-5 transition-opacity", overview.loading && "opacity-60")}>
          <Kpis d={overview.data} />

          <div className="grid gap-5 xl:grid-cols-3 [&>*]:min-w-0">
            <Card className="p-5 xl:col-span-2">
              <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                <h3 className="font-semibold text-stone-900">Evolução</h3>
                <div className="flex flex-wrap items-end gap-2">
                  <div className="w-56">
                    <Select aria-label="Métrica" value={metric} onChange={(e) => setMetric(e.target.value as UsageMetric)}>
                      {METRICS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                    </Select>
                  </div>
                  <Segmented<UsageGroupBy>
                    id="usage-group"
                    value={groupBy}
                    onChange={setGroupBy}
                    options={[{ value: "day", label: "Dia" }, { value: "week", label: "Semana" }, { value: "month", label: "Mês" }]}
                  />
                </div>
              </div>
              {series.loading && !series.data ? (
                <Skeleton className="h-56 w-full rounded-xl" />
              ) : series.error || !series.data ? (
                <ErrorState message={series.error ?? "Erro ao carregar"} onRetry={() => series.reload()} />
              ) : (
                <div className={cn("transition-opacity", series.loading && "opacity-60")}>
                  <BarChart
                    series={[{ label: meta.label, color: "bg-brand-500" }]}
                    format={fmt}
                    points={series.data.data.map((p) => ({ label: shortDay(p.bucket), title: shortDay(p.bucket), values: [p.value ?? 0] }))}
                  />
                </div>
              )}
            </Card>

            <Card className="p-5">
              <h3 className="mb-4 font-semibold text-stone-900">Funil de licenças</h3>
              <dl className="space-y-3 text-sm">
                <Row label="Teste → ativa" value={nf.format(overview.data.funnel.conversions)} hint={overview.data.funnel.avgDaysToConvert != null ? `em média ${overview.data.funnel.avgDaysToConvert} dias` : undefined} />
                <Row label="Renovações" value={nf.format(overview.data.funnel.renewals)} />
                <Row label="Suspensas ou canceladas" value={nf.format(overview.data.funnel.churned)} tone={overview.data.funnel.churned ? "text-red-600" : undefined} />
              </dl>
              <h3 className="mt-6 mb-3 font-semibold text-stone-900">Volume no período</h3>
              <dl className="space-y-3 text-sm">
                <Row label="Agendamentos criados" value={nf.format(overview.data.volume.appointmentsCreated)} />
                <Row label="Agendamentos concluídos" value={nf.format(overview.data.volume.appointmentsCompleted)} />
                <Row label="Lançamentos" value={nf.format(overview.data.volume.transactions)} />
                <Row label="Receitas lançadas" value={formatCurrency(overview.data.volume.incomeCents)} />
                <Row label="Despesas lançadas" value={formatCurrency(overview.data.volume.expenseCents)} />
              </dl>
            </Card>
          </div>

          <div className="grid gap-5 xl:grid-cols-2 [&>*]:min-w-0">
            <Card className="p-5">
              <h3 className="mb-1 flex items-center gap-2 font-semibold text-stone-900"><AlertTriangle className="h-4 w-4 text-stone-400" /> Em risco</h3>
              <p className="mb-3 text-xs text-stone-500">Licença liberada, mas sem entrar há 14 dias ou mais (ou nunca entrou).</p>
              <BusinessLinks
                empty="Nenhuma empresa em risco."
                items={overview.data.licenses.atRisk.map((b) => ({ id: b.id, name: b.name, right: b.daysSinceLogin == null ? "Nunca entrou" : `${b.daysSinceLogin} dias sem entrar` }))}
              />
            </Card>
            <Card className="p-5">
              <h3 className="mb-1 flex items-center gap-2 font-semibold text-stone-900"><Users className="h-4 w-4 text-stone-400" /> Perto do limite de usuários</h3>
              <p className="mb-3 text-xs text-stone-500">Usando 80% ou mais das vagas do plano: bom momento para oferecer upgrade.</p>
              <BusinessLinks
                empty="Nenhuma empresa perto do limite."
                items={overview.data.licenses.nearUserLimit.map((b) => ({ id: b.id, name: b.name, right: `${b.activeUsers} de ${b.maxUsers}` }))}
              />
            </Card>
            <Card className="p-5">
              <h3 className="mb-4 font-semibold text-stone-900">Adoção por área</h3>
              <HBars
                items={overview.data.adoption.map((a) => ({ label: ENTITY[a.entity] ?? a.entity, value: a.businesses, hint: `${pct(a.share)} · ${nf.format(a.actions)} ações` }))}
                format={(n) => `${nf.format(n)} ${n === 1 ? "empresa" : "empresas"}`}
              />
            </Card>
            <Card className="p-5">
              <h3 className="mb-4 font-semibold text-stone-900">Empresas mais ativas</h3>
              <HBars
                color="bg-emerald-500"
                items={overview.data.topBusinesses.map((b) => ({ label: b.name, value: b.actions, hint: `${nf.format(b.logins)} logins` }))}
                format={(n) => `${nf.format(n)} ações`}
              />
            </Card>
            <Card className="p-5 xl:col-span-2">
              <h3 className="mb-4 font-semibold text-stone-900">Quem mais usa a API</h3>
              <HBars
                color="bg-sky-500"
                items={overview.data.topRequesters.map((r) => ({
                  label: r.name ?? "Sem empresa (login, admin…)",
                  value: r.requests,
                  hint: r.errors || r.slow ? `${nf.format(r.errors)} erros · ${nf.format(r.slow)} lentas` : undefined,
                }))}
                format={(n) => `${nf.format(n)} req.`}
              />
            </Card>
          </div>
        </div>
      )}
    </>
  );
}

function Kpis({ d }: { d: UsageOverview }) {
  const last = d.mrrSeries.at(-1);
  const first = d.mrrSeries[0];
  const delta = last && first && d.mrrSeries.length > 1 ? last.mrrCents - first.mrrCents : null;
  const items = [
    { icon: CircleDollarSign, tone: "bg-emerald-50 text-emerald-600", label: "Receita mensal (MRR)", value: formatCurrency(d.licenses.mrrCents), hint: delta == null ? `${d.licenses.paying} pagantes` : `${delta >= 0 ? "+" : "−"}${formatCurrency(Math.abs(delta))} no período · ${d.licenses.paying} pagantes` },
    { icon: Building2, tone: "bg-brand-50 text-brand-700", label: "Ticket médio (ARPA)", value: d.licenses.arpaCents == null ? "—" : formatCurrency(d.licenses.arpaCents), hint: "Por empresa pagante" },
    { icon: UserPlus, tone: "bg-sky-50 text-sky-700", label: "Novas empresas", value: nf.format(d.licenses.newBusinesses) },
    { icon: UserMinus, tone: "bg-rose-50 text-rose-600", label: "Perdidas no período", value: nf.format(d.funnel.churned), hint: "Suspensas ou canceladas" },
    { icon: Users, tone: "bg-violet-50 text-violet-600", label: "Usuários ativos (30 dias)", value: nf.format(d.engagement.activeUsers.month), hint: `${nf.format(d.engagement.activeUsers.day)} hoje · ${nf.format(d.engagement.activeUsers.week)} em 7 dias` },
    { icon: Building2, tone: "bg-amber-50 text-amber-700", label: "Empresas ativas (30 dias)", value: nf.format(d.engagement.activeBusinesses.month), hint: `${nf.format(d.engagement.activeBusinesses.day)} hoje · ${nf.format(d.engagement.activeBusinesses.week)} em 7 dias` },
    { icon: Repeat, tone: "bg-teal-50 text-teal-700", label: "Recorrência de uso", value: pct(d.engagement.stickiness), hint: "Média diária ÷ ativos no mês" },
    { icon: LogIn, tone: "bg-stone-100 text-stone-700", label: "Entradas", value: nf.format(d.volume.logins), hint: `${nf.format(d.engagement.loginFailures)} tentativas falhas` },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      {items.map((k, i) => (
        <motion.div key={k.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
          <Card className="h-full p-4 sm:p-5">
            <div className={cn("flex h-9 w-9 items-center justify-center rounded-xl", k.tone)}><k.icon className="h-[18px] w-[18px]" /></div>
            <p className="mt-3 text-sm text-stone-500">{k.label}</p>
            <p className="mt-0.5 font-display text-lg font-semibold whitespace-nowrap text-stone-900 sm:text-2xl">{k.value}</p>
            {k.hint && <p className="mt-0.5 text-xs text-stone-400">{k.hint}</p>}
          </Card>
        </motion.div>
      ))}
    </div>
  );
}

function Row({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-stone-600">{label}</dt>
      <dd className={cn("text-right font-semibold text-stone-900 tabular-nums", tone)}>
        {value}
        {hint && <span className="ml-1.5 text-xs font-normal text-stone-400">{hint}</span>}
      </dd>
    </div>
  );
}

function BusinessLinks({ items, empty }: { items: { id: string; name: string; right: string }[]; empty: string }) {
  if (!items.length) return <p className="py-4 text-center text-sm text-stone-400">{empty}</p>;
  return (
    <ul className="-mx-5 max-h-72 divide-y divide-stone-100 overflow-y-auto">
      {items.map((b) => (
        <li key={b.id}>
          <Link href={`/admin/empresas?id=${b.id}`} className="flex items-center gap-3 px-5 py-2.5 hover:bg-stone-50">
            <span className="min-w-0 flex-1 truncate font-medium text-stone-900">{b.name}</span>
            <span className="shrink-0 text-xs text-stone-500">{b.right}</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-stone-300" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
