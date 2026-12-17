/**
 * PAINEL ADMIN — uso do produto e observabilidade da API.
 * /api/admin/usage/* e /api/admin/observability/* (token da plataforma, sem modo demonstração).
 */
import type { Paged } from "./admin";
import { http } from "./http";

const A = { auth: "admin" as const };
const enc = encodeURIComponent;

function qs(params: Record<string, string | number | undefined | null>) {
  const q = new URLSearchParams(
    Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null && v !== "")
      .map(([k, v]) => [k, String(v)]),
  ).toString();
  return q ? `?${q}` : "";
}

/* ---------------------------------- Observabilidade ---------------------------------- */

/** Percentil aproximado: `{ le }` = até esse limite (ms); `{ gt }` = acima dele. */
export type Percentile = { le: number } | { gt: number } | null;

export interface MetricSummary {
  count: number;
  errors: number;
  clientErrors: number;
  errorRate: number;
  avgMs: number | null;
  maxMs: number | null;
  p50: Percentile;
  p95: Percentile;
  p99: Percentile;
}

export type SignalSeverity = "info" | "warning" | "critical";
export interface Signal {
  code: string;
  severity: SignalSeverity;
  message: string;
  action: string;
}

export interface ProcessSample {
  minute: string;
  rssBytes: number;
  heapUsedBytes: number;
  eventLoopP99Ms: number;
  poolTotal: number;
  poolWaiting: number;
  dbPingMs: number | null;
  uptimeSeconds: number;
  version: string;
  dropped: number;
}

export interface ObsPeriod {
  from: string;
  to: string;
}

export interface ObsOverview {
  period: ObsPeriod;
  source: "minute" | "hour";
  totals: MetricSummary;
  events: { error: number; slow: number };
  process: ProcessSample | null;
  signals: Signal[];
}

export type ObsKind = "http" | "op";
export type ObsSort = "p95" | "errors" | "count" | "avg";

export interface ObsRouteRow extends MetricSummary {
  name: string;
  method: string;
}
export interface ObsRoutes {
  period: ObsPeriod;
  source: string;
  kind: ObsKind;
  data: ObsRouteRow[];
}

export interface ObsRouteSeries {
  period: ObsPeriod;
  source: string;
  step: string;
  name: string;
  data: ({ at: string } & MetricSummary)[];
}

export interface ObsEvent {
  id: number | string;
  at: string;
  requestId: string;
  kind: "error" | "slow";
  method: string;
  route: string;
  status: number;
  durationMs: number;
  businessId: string | null;
  userId: string | null;
  message: string | null;
}
export interface ObsEventDetail extends ObsEvent {
  stack: string | null;
}

export interface ProcessPoint {
  at: string;
  rssBytes: number;
  heapUsedBytes: number;
  eventLoopP99Ms: number;
  poolTotal: number;
  poolWaiting: number;
  dbPingMs: number | null;
  dbPingFailures: number;
  dropped: number;
  uptimeSeconds: number;
  version: string;
}

export interface ObsPeriodQuery {
  from?: string;
  to?: string;
}

/* ------------------------------------ Uso do produto ----------------------------------- */

export interface UsageWindows {
  day: number;
  week: number;
  month: number;
  period: number;
}

export interface UsageOverview {
  period: { from: string; to: string };
  licenses: {
    byState: Record<string, number>;
    mrrCents: number;
    paying: number;
    arpaCents: number | null;
    newBusinesses: number;
    atRisk: { id: string; name: string; state: string; daysSinceLogin: number | null }[];
    nearUserLimit: { id: string; name: string; activeUsers: number; maxUsers: number }[];
  };
  funnel: { conversions: number; renewals: number; churned: number; avgDaysToConvert: number | null };
  engagement: {
    activeUsers: UsageWindows;
    activeBusinesses: UsageWindows;
    avgDailyActiveUsers: number;
    stickiness: number | null;
    loginFailures: number;
  };
  volume: {
    logins: number;
    appointmentsCreated: number;
    appointmentsCompleted: number;
    transactions: number;
    incomeCents: number;
    expenseCents: number;
  };
  mrrSeries: { day: string; mrrCents: number }[];
  /** Por entidade (client, appointment, transaction…): empresas que a alteraram e total de ações. */
  adoption: { entity: string; businesses: number; actions: number; share: number | null }[];
  topBusinesses: {
    businessId: string;
    name: string;
    logins: number;
    actions: number;
    appointmentsCreated: number;
    incomeCents: number;
    expenseCents: number;
  }[];
  topRequesters: { businessId: string | null; name: string | null; requests: number; errors: number; slow: number }[];
}

export type UsageMetric =
  | "mrr"
  | "activeBusinesses"
  | "activeUsers"
  | "logins"
  | "appointmentsCreated"
  | "appointmentsCompleted"
  | "transactions"
  | "income"
  | "expense"
  | "requests"
  | "errors";
export type UsageGroupBy = "day" | "week" | "month";

export interface UsageSeries {
  period: { from: string; to: string };
  metric: UsageMetric;
  groupBy: UsageGroupBy;
  /** `bucket` é a data de início do intervalo; `value` é null em dias sem dados (ex.: MRR sem snapshot). */
  data: { bucket: string; value: number | null }[];
}

export interface UsageBusiness {
  businessId: string;
  period: { from: string; to: string };
  daily: {
    day: string;
    logins: number;
    loginFailures: number;
    activeUsers: number;
    activity: Record<string, number>;
    appointmentsCreated: number;
    appointmentsCompleted: number;
    transactionsCount: number;
    incomeCents: number;
    expenseCents: number;
    licenseStatus: string | null;
    licenseState: string | null;
    plan: string | null;
    monthlyPriceCents: number | null;
    usable: boolean | null;
  }[];
  requests: { day: string; requests: number; errors: number; slow: number }[];
  recentErrors: Omit<ObsEvent, "id" | "userId" | "businessId">[];
}

/** Período do painel de uso, em datas locais AAAA-MM-DD (sem from/to: últimos 30 dias). */
export interface UsagePeriodQuery {
  from?: string;
  to?: string;
}

export const adminMetricsApi = {
  obsOverview: (q: ObsPeriodQuery = {}) => http<ObsOverview>(`/api/admin/observability/overview${qs({ ...q })}`, A),
  obsRoutes: (q: ObsPeriodQuery & { kind?: ObsKind; sort?: ObsSort; limit?: number } = {}) =>
    http<ObsRoutes>(`/api/admin/observability/routes${qs({ ...q })}`, A),
  obsRouteSeries: (q: ObsPeriodQuery & { name: string; kind?: ObsKind; method?: string }) =>
    http<ObsRouteSeries>(`/api/admin/observability/routes/series${qs({ ...q })}`, A),
  obsEvents: (q: ObsPeriodQuery & { kind?: "error" | "slow"; route?: string; businessId?: string; status?: number; page?: number; pageSize?: number } = {}) =>
    http<Paged<ObsEvent>>(`/api/admin/observability/events${qs({ ...q })}`, A),
  obsEvent: (requestId: string) =>
    http<{ requestId: string; events: ObsEventDetail[] }>(`/api/admin/observability/events/${enc(requestId)}`, A),
  obsProcess: (q: ObsPeriodQuery = {}) =>
    http<{ period: ObsPeriod; step: string; data: ProcessPoint[] }>(`/api/admin/observability/process${qs({ ...q })}`, A),

  usageOverview: (q: UsagePeriodQuery = {}) => http<UsageOverview>(`/api/admin/usage/overview${qs({ ...q })}`, A),
  usageSeries: (q: UsagePeriodQuery & { metric: UsageMetric; groupBy?: UsageGroupBy }) =>
    http<UsageSeries>(`/api/admin/usage/series${qs({ ...q })}`, A),
  usageBusiness: (id: string, q: UsagePeriodQuery = {}) =>
    http<UsageBusiness>(`/api/admin/usage/businesses/${enc(id)}${qs({ ...q })}`, A),
};
