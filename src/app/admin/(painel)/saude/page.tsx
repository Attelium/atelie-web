"use client";

import { Activity, AlertOctagon, AlertTriangle, Gauge, Info, RefreshCw, ServerCrash, Timer } from "lucide-react";
import { useState } from "react";
import { BarChart } from "@/components/charts/bar-chart";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Badge, Card, EmptyState, ErrorState, PageHeader, Segmented, type BadgeTone } from "@/components/ui/misc";
import { Skeleton, SkeletonCards, SkeletonRows } from "@/components/ui/skeleton";
import {
  adminMetricsApi,
  type MetricSummary,
  type ObsEvent,
  type ObsKind,
  type ObsRouteRow,
  type ObsSort,
  type Percentile,
  type Signal,
  type SignalSeverity,
} from "@/lib/api/admin-metrics";
import { useResource } from "@/lib/hooks";
import { cn, formatDate } from "@/lib/utils";

type Range = "1h" | "24h" | "7d" | "30d";
const RANGE_MS: Record<Range, number> = { "1h": 3_600_000, "24h": 86_400_000, "7d": 7 * 86_400_000, "30d": 30 * 86_400_000 };

const nf = new Intl.NumberFormat("pt-BR");
const pctText = (n: number) => `${(n * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;
const ms = (n: number | null | undefined) => (n == null ? "—" : n >= 1000 ? `${(n / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} s` : `${Math.round(n)} ms`);
const mb = (bytes: number) => `${Math.round(bytes / 1048576)} MB`;

/** P95 etc. vêm como faixa: `{ le }` = até esse valor, `{ gt }` = acima dele. */
function pctl(p: Percentile) {
  if (!p) return "—";
  return "le" in p ? `≤ ${ms(p.le)}` : `> ${ms(p.gt)}`;
}
const pctlValue = (p: Percentile) => (!p ? 0 : "le" in p ? p.le : p.gt);

const stamp = (iso: string, wide: boolean) =>
  wide
    ? formatDate(iso, { day: "2-digit", month: "2-digit" })
    : new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
const stampFull = (iso: string) => formatDate(iso, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });

const SEVERITY: Record<SignalSeverity, { tone: BadgeTone; box: string; icon: React.ElementType; label: string }> = {
  critical: { tone: "red", box: "border-red-200 bg-red-50/60", icon: AlertOctagon, label: "Crítico" },
  warning: { tone: "amber", box: "border-amber-200 bg-amber-50/60", icon: AlertTriangle, label: "Atenção" },
  info: { tone: "blue", box: "border-sky-200 bg-sky-50/60", icon: Info, label: "Informativo" },
};

const statusTone = (s: number): BadgeTone => (s >= 500 ? "red" : s >= 400 ? "amber" : "green");

export default function AdminHealthPage() {
  const [range, setRange] = useState<Range>("24h");
  const period = () => ({ from: new Date(Date.now() - RANGE_MS[range]).toISOString(), to: new Date().toISOString() });

  const overview = useResource(() => adminMetricsApi.obsOverview(period()), [range]);
  const wide = RANGE_MS[range] > 2 * 86_400_000;

  return (
    <>
      <PageHeader
        icon={<Activity className="h-6 w-6" />}
        title="Saúde da API"
        description="Erros, lentidão e consumo de recursos do servidor. Os números chegam em lotes de até 1 minuto."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Segmented<Range>
              id="health-range"
              value={range}
              onChange={setRange}
              options={[{ value: "1h", label: "1 h" }, { value: "24h", label: "24 h" }, { value: "7d", label: "7 dias" }, { value: "30d", label: "30 dias" }]}
            />
            <Button variant="outline" size="sm" onClick={() => overview.reload(true)} aria-label="Atualizar"><RefreshCw className="h-4 w-4" /> Atualizar</Button>
          </div>
        }
      />

      {overview.loading && !overview.data ? (
        <SkeletonCards count={8} />
      ) : overview.error || !overview.data ? (
        <Card><ErrorState message={overview.error ?? "Erro ao carregar"} onRetry={() => overview.reload()} /></Card>
      ) : (
        <div className={cn("space-y-5 transition-opacity", overview.loading && "opacity-60")}>
          <Signals signals={overview.data.signals} />
          <Kpis totals={overview.data.totals} events={overview.data.events} />
          <RoutesCard range={range} />
          <ProcessCard range={range} wide={wide} />
          <EventsCard range={range} />
        </div>
      )}
    </>
  );
}

function Signals({ signals }: { signals: Signal[] }) {
  if (!signals.length)
    return <Card className="border-emerald-200 bg-emerald-50/50 p-4 text-sm font-medium text-emerald-800">Tudo certo: nenhum sinal de alerta ativo agora.</Card>;
  return (
    <div className="space-y-2">
      {signals.map((s) => {
        const v = SEVERITY[s.severity];
        return (
          <div key={s.code} className={cn("flex items-start gap-3 rounded-2xl border p-4", v.box)}>
            <v.icon className="mt-0.5 h-5 w-5 shrink-0 text-stone-600" />
            <div className="min-w-0 flex-1">
              <p className="font-medium text-stone-900">{s.message}</p>
              <p className="mt-0.5 text-sm text-stone-600">Por onde começar: {s.action}</p>
            </div>
            <Badge tone={v.tone}>{v.label}</Badge>
          </div>
        );
      })}
    </div>
  );
}

function Kpis({ totals, events }: { totals: MetricSummary; events: { error: number; slow: number } }) {
  const items = [
    { icon: Gauge, tone: "bg-brand-50 text-brand-700", label: "Requisições", value: nf.format(totals.count), hint: `Média ${ms(totals.avgMs)} · máx. ${ms(totals.maxMs)}` },
    { icon: ServerCrash, tone: totals.errors ? "bg-red-50 text-red-600" : "bg-emerald-50 text-emerald-600", label: "Erros do servidor (5xx)", value: nf.format(totals.errors), hint: `${pctText(totals.errorRate)} das respostas` },
    { icon: AlertTriangle, tone: "bg-amber-50 text-amber-700", label: "Erros do cliente (4xx)", value: nf.format(totals.clientErrors), hint: "Dados inválidos, sem permissão…" },
    { icon: Timer, tone: "bg-sky-50 text-sky-700", label: "Tempo de resposta P95", value: pctl(totals.p95), hint: `P50 ${pctl(totals.p50)} · P99 ${pctl(totals.p99)}` },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      {items.map((k) => (
        <Card key={k.label} className="h-full p-4 sm:p-5">
          <div className={cn("flex h-9 w-9 items-center justify-center rounded-xl", k.tone)}><k.icon className="h-[18px] w-[18px]" /></div>
          <p className="mt-3 text-sm text-stone-500">{k.label}</p>
          <p className="mt-0.5 font-display text-lg font-semibold whitespace-nowrap text-stone-900 sm:text-2xl">{k.value}</p>
          <p className="mt-0.5 text-xs text-stone-400">{k.hint}</p>
        </Card>
      ))}
      <p className="col-span-2 -mt-1 text-xs text-stone-400 xl:col-span-4">
        Eventos gravados no período: {nf.format(events.error)} com erro e {nf.format(events.slow)} lentos. Percentis são faixas aproximadas: “≤ 250 ms” quer dizer que o valor cai até esse limite.
      </p>
    </div>
  );
}

/* ------------------------------------ rotas ------------------------------------ */

function RoutesCard({ range }: { range: Range }) {
  const [kind, setKind] = useState<ObsKind>("http");
  const [sort, setSort] = useState<ObsSort>("p95");
  const [open, setOpen] = useState<ObsRouteRow | null>(null);
  const routes = useResource(
    () => adminMetricsApi.obsRoutes({ from: new Date(Date.now() - RANGE_MS[range]).toISOString(), kind, sort, limit: 20 }),
    [range, kind, sort],
  );

  return (
    <Card className="p-5">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="font-semibold text-stone-900">{kind === "http" ? "Rotas da API" : "Etapas medidas"}</h3>
          <p className="text-xs text-stone-500">{kind === "http" ? "Cada rota pelo padrão (ex.: /api/clients/:id)." : "Passos internos dos fluxos críticos: login, importação, agendamento…"} Clique para ver a evolução.</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Segmented<ObsKind> id="routes-kind" value={kind} onChange={setKind} options={[{ value: "http", label: "Rotas" }, { value: "op", label: "Etapas" }]} />
          <div className="w-52">
            <Select aria-label="Ordenar por" value={sort} onChange={(e) => setSort(e.target.value as ObsSort)}>
              <option value="p95">Mais lentas (P95)</option>
              <option value="errors">Mais erros</option>
              <option value="count">Mais chamadas</option>
              <option value="avg">Maior média</option>
            </Select>
          </div>
        </div>
      </div>

      {routes.loading && !routes.data ? (
        <SkeletonRows rows={5} />
      ) : routes.error || !routes.data ? (
        <ErrorState message={routes.error ?? "Erro ao carregar"} onRetry={() => routes.reload()} />
      ) : !routes.data.data.length ? (
        <EmptyState icon={<Activity />} title="Sem medições no período" description="Use o sistema por alguns instantes e atualize: as métricas são gravadas a cada minuto." />
      ) : (
        <div className={cn("-mx-5 overflow-x-auto transition-opacity", routes.loading && "opacity-60")}>
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-stone-100 text-left text-xs text-stone-500">
                <th className="px-5 pb-2 font-medium">Rota</th>
                <th className="pb-2 text-right font-medium">Chamadas</th>
                <th className="pb-2 text-right font-medium">Erros 5xx</th>
                <th className="pb-2 text-right font-medium">Média</th>
                <th className="pb-2 text-right font-medium">P95</th>
                <th className="px-5 pb-2 text-right font-medium">P99</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-50">
              {routes.data.data.map((r) => (
                <tr key={`${r.method}-${r.name}`} className="cursor-pointer hover:bg-stone-50" onClick={() => setOpen(r)}>
                  <td className="px-5 py-2.5">
                    <button type="button" className="text-left" onClick={() => setOpen(r)}>
                      {r.method && <span className="mr-2 rounded bg-stone-100 px-1.5 py-0.5 text-[11px] font-semibold text-stone-600">{r.method}</span>}
                      <span className="font-mono text-[13px] text-stone-800">{r.name}</span>
                    </button>
                  </td>
                  <td className="py-2.5 text-right tabular-nums">{nf.format(r.count)}</td>
                  <td className={cn("py-2.5 text-right tabular-nums", r.errors && "font-semibold text-red-600")}>{nf.format(r.errors)}</td>
                  <td className="py-2.5 text-right tabular-nums">{ms(r.avgMs)}</td>
                  <td className="py-2.5 text-right tabular-nums">{pctl(r.p95)}</td>
                  <td className="px-5 py-2.5 text-right tabular-nums">{pctl(r.p99)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && <RouteSeriesModal row={open} kind={kind} range={range} onClose={() => setOpen(null)} />}
    </Card>
  );
}

function RouteSeriesModal({ row, kind, range, onClose }: { row: ObsRouteRow; kind: ObsKind; range: Range; onClose: () => void }) {
  const { data, loading, error, reload } = useResource(
    () => adminMetricsApi.obsRouteSeries({ from: new Date(Date.now() - RANGE_MS[range]).toISOString(), name: row.name, kind, method: row.method || undefined }),
    [row.name, row.method, kind, range],
  );
  const wide = RANGE_MS[range] > 2 * 86_400_000;
  const points = (data?.data ?? []).map((p) => ({ label: stamp(p.at, wide), title: stampFull(p.at), p }));
  return (
    <Modal open onClose={onClose} size="lg" title={row.name} description={`${row.method ? `${row.method} · ` : ""}${nf.format(row.count)} chamadas no período`} icon={<Activity className="h-5 w-5" />}>
      {loading && !data ? (
        <Skeleton className="h-56 w-full rounded-xl" />
      ) : error || !data ? (
        <ErrorState message={error ?? "Erro"} onRetry={() => reload()} />
      ) : (
        <div className="space-y-6">
          <div>
            <p className="mb-2 text-sm font-medium text-stone-700">Chamadas e erros 5xx</p>
            <BarChart
              height="h-40"
              series={[{ label: "Chamadas", color: "bg-brand-500" }, { label: "Erros 5xx", color: "bg-red-500" }]}
              format={(n) => nf.format(n)}
              points={points.map(({ label, title, p }) => ({ label, title, values: [p.count, p.errors] }))}
            />
          </div>
          <div>
            <p className="mb-2 text-sm font-medium text-stone-700">Tempo de resposta P95 (limite superior da faixa)</p>
            <BarChart
              height="h-40"
              series={[{ label: "P95", color: "bg-sky-500" }]}
              format={(n) => ms(n)}
              points={points.map(({ label, title, p }) => ({ label, title, values: [pctlValue(p.p95)] }))}
            />
          </div>
        </div>
      )}
    </Modal>
  );
}

/* ----------------------------------- processo ----------------------------------- */

type ProcView = "memory" | "loop" | "db";

function ProcessCard({ range, wide }: { range: Range; wide: boolean }) {
  const [view, setView] = useState<ProcView>("memory");
  const proc = useResource(() => adminMetricsApi.obsProcess({ from: new Date(Date.now() - RANGE_MS[range]).toISOString() }), [range]);

  const spec = {
    memory: { color: "bg-violet-500", label: "Memória (RSS)", fmt: mb, pick: (p: { rssBytes: number }) => p.rssBytes },
    loop: { color: "bg-amber-500", label: "Atraso do event loop (P99)", fmt: (n: number) => ms(n), pick: (p: { eventLoopP99Ms: number }) => p.eventLoopP99Ms },
    db: { color: "bg-emerald-500", label: "Ping do banco", fmt: (n: number) => ms(n), pick: (p: { dbPingMs: number | null }) => p.dbPingMs ?? 0 },
  }[view];

  const data = proc.data?.data ?? [];
  const last = data.at(-1);
  const failures = data.reduce((s, p) => s + p.dbPingFailures, 0);
  const dropped = data.reduce((s, p) => s + p.dropped, 0);

  return (
    <Card className="p-5">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="font-semibold text-stone-900">Processo e banco</h3>
          <p className="text-xs text-stone-500">{last ? `Versão ${last.version} · no ar há ${uptime(last.uptimeSeconds)} · conexões ${last.poolTotal} (${last.poolWaiting} esperando)` : "Sem amostras no período."}</p>
        </div>
        <Segmented<ProcView>
          id="proc-view"
          value={view}
          onChange={setView}
          options={[{ value: "memory", label: "Memória" }, { value: "loop", label: "Event loop" }, { value: "db", label: "Banco" }]}
        />
      </div>
      {proc.loading && !proc.data ? (
        <Skeleton className="h-48 w-full rounded-xl" />
      ) : proc.error || !proc.data ? (
        <ErrorState message={proc.error ?? "Erro ao carregar"} onRetry={() => proc.reload()} />
      ) : !data.length ? (
        <EmptyState icon={<Activity />} title="Sem amostras" description="A API grava uma amostra por minuto. Se isso persistir, confira se ela está no ar e conectada ao banco." />
      ) : (
        <div className={cn("transition-opacity", proc.loading && "opacity-60")}>
          <BarChart
            height="h-44"
            series={[{ label: spec.label, color: spec.color }]}
            format={spec.fmt}
            points={data.map((p) => ({ label: stamp(p.at, wide), title: stampFull(p.at), values: [spec.pick(p as never)] }))}
          />
          {(failures > 0 || dropped > 0) && (
            <p className="mt-3 text-sm text-amber-700">
              {failures > 0 && `${failures} ${failures === 1 ? "teste" : "testes"} do banco falharam. `}
              {dropped > 0 && `${dropped} registros de métricas foram descartados.`}
            </p>
          )}
        </div>
      )}
    </Card>
  );
}

function uptime(sec: number) {
  if (sec < 3600) return `${Math.max(1, Math.round(sec / 60))} min`;
  if (sec < 86400) return `${Math.round(sec / 3600)} h`;
  return `${Math.round(sec / 86400)} dias`;
}

/* ------------------------------------ eventos ------------------------------------ */

function EventsCard({ range }: { range: Range }) {
  const [kind, setKind] = useState<"" | "error" | "slow">("");
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const [lookup, setLookup] = useState("");
  const events = useResource(
    () => adminMetricsApi.obsEvents({ from: new Date(Date.now() - RANGE_MS[range]).toISOString(), kind: kind || undefined, page, pageSize: 15 }),
    [range, kind, page],
  );

  return (
    <Card className="p-5">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="font-semibold text-stone-900">Erros e requisições lentas</h3>
          <p className="text-xs text-stone-500">Erros 5xx e respostas acima de 1 s (5 s em importação e relatórios). Guarda até 100 por minuto.</p>
        </div>
        <Segmented<"" | "error" | "slow">
          id="events-kind"
          value={kind}
          onChange={(v) => { setKind(v); setPage(1); }}
          options={[{ value: "", label: "Todos" }, { value: "error", label: "Erros" }, { value: "slow", label: "Lentas" }]}
        />
      </div>

      <form
        className="mb-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (lookup.trim()) setOpenId(lookup.trim());
        }}
      >
        <input
          value={lookup}
          onChange={(e) => setLookup(e.target.value)}
          aria-label="Buscar por X-Request-Id"
          placeholder="Buscar pelo X-Request-Id de uma resposta…"
          className="h-10 min-w-0 flex-1 rounded-xl border border-stone-200 bg-white px-3.5 font-mono text-sm outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-100"
        />
        <Button type="submit" variant="outline" size="sm" disabled={!lookup.trim()}>Buscar</Button>
      </form>

      {events.loading && !events.data ? (
        <SkeletonRows rows={5} />
      ) : events.error || !events.data ? (
        <ErrorState message={events.error ?? "Erro ao carregar"} onRetry={() => events.reload()} />
      ) : !events.data.data.length ? (
        <EmptyState icon={<Activity />} title="Nenhum evento no período" description="Sem erros 5xx nem requisições lentas. É o que esperamos ver." />
      ) : (
        <div className={cn("transition-opacity", events.loading && "opacity-60")}>
          <ul className="-mx-5 divide-y divide-stone-100">
            {events.data.data.map((ev) => (
              <li key={ev.id}>
                <button type="button" onClick={() => setOpenId(ev.requestId)} className="flex w-full items-center gap-3 px-5 py-2.5 text-left hover:bg-stone-50">
                  <Badge tone={ev.kind === "error" ? "red" : "amber"}>{ev.kind === "error" ? "Erro" : "Lenta"}</Badge>
                  <Badge tone={statusTone(ev.status)}>{ev.status}</Badge>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-stone-900"><span className="mr-1.5 font-semibold text-stone-500">{ev.method}</span><span className="font-mono text-[13px]">{ev.route}</span></p>
                    {ev.message && <p className="truncate text-xs text-stone-500">{ev.message}</p>}
                  </div>
                  <div className="shrink-0 text-right text-xs text-stone-500">
                    <p className="font-medium text-stone-700 tabular-nums">{ms(ev.durationMs)}</p>
                    <p>{stampFull(ev.at)}</p>
                  </div>
                </button>
              </li>
            ))}
          </ul>
          {events.data.totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between text-sm text-stone-500">
              <span>{nf.format(events.data.total)} eventos · página {events.data.page} de {events.data.totalPages}</span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Anterior</Button>
                <Button size="sm" variant="outline" disabled={page >= events.data.totalPages} onClick={() => setPage((p) => p + 1)}>Próxima</Button>
              </div>
            </div>
          )}
        </div>
      )}
      {openId && <EventModal requestId={openId} onClose={() => setOpenId(null)} />}
    </Card>
  );
}

function EventModal({ requestId, onClose }: { requestId: string; onClose: () => void }) {
  const { data, loading, error, reload } = useResource(() => adminMetricsApi.obsEvent(requestId), [requestId]);
  return (
    <Modal open onClose={onClose} size="lg" title="Detalhe da requisição" description={requestId} icon={<ServerCrash className="h-5 w-5" />}>
      {loading && !data ? (
        <SkeletonRows rows={3} />
      ) : error || !data ? (
        <ErrorState message={error ?? "Erro"} onRetry={() => reload()} />
      ) : (
        <div className="space-y-4">
          {data.events.map((ev: ObsEvent & { stack?: string | null }) => (
            <div key={ev.id} className="rounded-2xl border border-stone-100 bg-stone-50/60 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={ev.kind === "error" ? "red" : "amber"}>{ev.kind === "error" ? "Erro" : "Lenta"}</Badge>
                <Badge tone={statusTone(ev.status)}>{ev.status}</Badge>
                <span className="font-mono text-[13px] text-stone-800">{ev.method} {ev.route}</span>
              </div>
              <p className="mt-2 text-xs text-stone-500">
                {stampFull(ev.at)} · {ms(ev.durationMs)}
                {ev.businessId && ` · empresa ${ev.businessId}`}
                {ev.userId && ` · usuário ${ev.userId}`}
              </p>
              {ev.message && <p className="mt-2 text-sm text-stone-800">{ev.message}</p>}
              {ev.stack && <pre className="mt-3 max-h-64 overflow-auto rounded-xl bg-stone-900 p-3 text-xs leading-relaxed text-stone-100">{ev.stack}</pre>}
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
