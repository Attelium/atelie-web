/**
 * NOTIFICAÇÕES — /api/notifications (todas as pessoas; o filtro por papel é da API).
 * Atividades = o que outras pessoas fizeram (vem do log). Alertas = situações em aberto
 * calculadas na hora (contas vencidas, próximo atendimento…), que somem quando resolvidas.
 */
import { http } from "./http";
import { pick } from "./mode";
import { latency } from "./mock/db";

export type EventType =
  | "appointments_new"
  | "appointments_status"
  | "appointments_changed"
  | "clients"
  | "services"
  | "finance"
  | "team"
  | "security"
  | "logins"
  | "system";
export type AlertType = "bills_overdue" | "bills_due" | "receivables_overdue" | "appointments_upcoming" | "license";
export type Tone = "info" | "brand" | "success" | "warning" | "danger";

export interface NotificationEvent {
  id: string;
  type: EventType | null;
  action: string;
  entityType: string | null;
  entityId: string | null;
  title: string;
  body: string;
  link: string | null;
  tone: Tone;
  support: boolean;
  createdAt: string;
  unread: boolean;
}

export interface NotificationAlert {
  /** Muda quando o conjunto de itens muda: serve para avisar só do que é novo. */
  key: string;
  type: AlertType;
  severity: "info" | "warning" | "danger";
  title: string;
  body: string;
  link: string | null;
  count: number;
  amountCents: number | null;
  items: { key: string; title: string; subtitle: string | null; dueDate: string | null; amountCents: number | null; estimated: boolean }[];
}

export interface Delivery {
  toast: boolean;
  browser: boolean;
  sound: boolean;
}

export interface NotificationFeed {
  serverTime: string;
  lastReadAt: string;
  unread: number;
  hasMore: boolean;
  alerts: NotificationAlert[];
  delivery: Delivery;
  data: NotificationEvent[];
}

export interface NotificationPreferences extends Delivery {
  /** Só vêm os tipos que o papel da pessoa pode receber. */
  events: Partial<Record<EventType, boolean>>;
  alerts: Partial<Record<AlertType, boolean>>;
  billsDaysAhead: number;
  upcomingMinutes: number;
  includeOwn: boolean;
}

export type PreferencesPatch = Partial<Omit<NotificationPreferences, "events" | "alerts">> & {
  events?: Partial<Record<EventType, boolean>>;
  alerts?: Partial<Record<AlertType, boolean>>;
};

const real = {
  /** `before` + `beforeId`: continua depois da última atividade recebida. */
  feed: ({ limit = 20, before, beforeId }: { limit?: number; before?: string; beforeId?: string } = {}) =>
    http<NotificationFeed>(`/api/notifications?${new URLSearchParams({ limit: String(limit), ...(before ? { before } : {}), ...(beforeId ? { beforeId } : {}) })}`),
  markRead: (upTo?: string) => http<{ lastReadAt: string }>("/api/notifications/read", { method: "POST", body: upTo ? { upTo } : {} }),
  settings: () => http<NotificationPreferences>("/api/notifications/settings"),
  saveSettings: (patch: PreferencesPatch) => http<NotificationPreferences>("/api/notifications/settings", { method: "PUT", body: patch }),
};

/* ---------- demonstração: sem log de atividades; preferências no navegador ---------- */

const KEY = "atelie.mock.notifications";
const DEFAULTS: NotificationPreferences = {
  events: { appointments_new: true, appointments_status: true, appointments_changed: true, clients: true, services: false, finance: true, team: true, security: true, logins: false, system: true },
  alerts: { bills_overdue: true, bills_due: true, receivables_overdue: true, appointments_upcoming: true, license: true },
  billsDaysAhead: 3,
  upcomingMinutes: 60,
  includeOwn: false,
  toast: true,
  browser: false,
  sound: false,
};
const load = (): NotificationPreferences => {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return DEFAULTS;
  }
};

const mock: typeof real = {
  async feed() {
    await latency(150, 300);
    const p = load();
    const now = new Date().toISOString();
    return { serverTime: now, lastReadAt: now, unread: 0, hasMore: false, alerts: [], delivery: { toast: p.toast, browser: p.browser, sound: p.sound }, data: [] };
  },
  async markRead() {
    return { lastReadAt: new Date().toISOString() };
  },
  async settings() {
    await latency(150, 300);
    return load();
  },
  async saveSettings(patch) {
    const current = load();
    const next = { ...current, ...patch, events: { ...current.events, ...patch.events }, alerts: { ...current.alerts, ...patch.alerts } };
    localStorage.setItem(KEY, JSON.stringify(next));
    return next;
  },
};

export const notificationsApi = pick(real, mock);
