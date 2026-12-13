"use client";

import { AnimatePresence, motion } from "motion/react";
import { Bell, Siren, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { ALERT_INFO, eventIcon, SEVERITY_STYLE, TONE_STYLE } from "./catalog";
import { notificationsApi, type Delivery, type NotificationAlert, type NotificationEvent, type NotificationFeed } from "@/lib/api/notifications";
import { cn, uid } from "@/lib/utils";

const POLL_MS = 30_000;
const POPUP_MS = 8_000;
/** Disparado por quem muda algo que afeta as notificações (ex.: tela de configurações). */
export const NOTIFICATIONS_REFRESH_EVENT = "atelie:notifications-refresh";
const SEEN_ALERTS_KEY = "atelie.alerts.seen";

interface Popup {
  id: string;
  title: string;
  body: string;
  link: string | null;
  icon: React.ElementType;
  style: string;
}

interface NotificationContextValue {
  feed: NotificationFeed | null;
  /** Não lidas + alertas importantes (aviso/perigo). */
  badge: number;
  refresh: () => Promise<void>;
  markAllRead: () => Promise<void>;
  /** Mostra uma notificação de exemplo com as opções de entrega informadas. */
  test: (delivery: Delivery) => void;
}

const Ctx = createContext<NotificationContextValue>({ feed: null, badge: 0, refresh: async () => {}, markAllRead: async () => {}, test: () => {} });
export const useNotifications = () => useContext(Ctx);

/** Toquezinho curto feito na hora (sem arquivo de áudio). */
function chime() {
  try {
    const ctx = new AudioContext();
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, t);
    osc.frequency.setValueAtTime(1318, t + 0.12);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.5);
    osc.onended = () => ctx.close();
  } catch {
    /* navegador sem áudio: ignora */
  }
}

const browserAllowed = () => typeof Notification !== "undefined" && Notification.permission === "granted";

/** Por tipo de alerta, a quantidade da última consulta nesta sessão do navegador. */
const seenAlerts = (): Record<string, number> => {
  try {
    const v = JSON.parse(sessionStorage.getItem(SEEN_ALERTS_KEY) ?? "{}");
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
};

const eventPopup = (e: NotificationEvent): Omit<Popup, "id"> => ({ title: e.title, body: e.body, link: e.link, icon: eventIcon(e), style: TONE_STYLE[e.tone] });
const alertPopup = (a: NotificationAlert): Omit<Popup, "id"> => ({ title: a.title, body: a.body, link: a.link, icon: ALERT_INFO[a.type].icon, style: SEVERITY_STYLE[a.severity].icon });

export function NotificationProvider({ enabled, children }: { enabled: boolean; children: React.ReactNode }) {
  const router = useRouter();
  const [feed, setFeed] = useState<NotificationFeed | null>(null);
  const [popups, setPopups] = useState<Popup[]>([]);
  /** ids já vistos nesta aba; null = primeira carga (não anuncia o histórico). */
  const known = useRef<Set<string> | null>(null);

  const dismiss = useCallback((id: string) => setPopups((p) => p.filter((x) => x.id !== id)), []);

  const deliver = useCallback(
    (items: Omit<Popup, "id">[], delivery: Delivery) => {
      if (!items.length) return;
      const visible = document.visibilityState === "visible";
      if (delivery.sound) chime();
      if (delivery.browser && browserAllowed() && !visible) {
        for (const it of items.slice(0, 3)) {
          const n = new Notification(it.title, { body: it.body, tag: `${it.title}|${it.body}`, icon: "/favicon.ico" });
          n.onclick = () => {
            window.focus();
            if (it.link) router.push(it.link);
            n.close();
          };
        }
      }
      if (delivery.toast && visible) {
        const shown = items.length > 3 ? [{ title: `${items.length} novidades`, body: "Abra o sino para ver tudo o que aconteceu.", link: "/notificacoes", icon: Bell, style: TONE_STYLE.brand }] : items;
        const withIds = shown.map((p) => ({ ...p, id: uid() }));
        setPopups((current) => [...current, ...withIds].slice(-4));
        for (const p of withIds) setTimeout(() => dismiss(p.id), POPUP_MS);
      }
    },
    [dismiss, router],
  );

  const load = useCallback(async () => {
    let f: NotificationFeed;
    try {
      f = await notificationsApi.feed({ limit: 20 });
    } catch {
      return; // tenta de novo no próximo ciclo
    }
    setFeed(f);

    const fresh: Omit<Popup, "id">[] = [];
    if (known.current) for (const e of f.data) if (e.unread && !known.current.has(e.id)) fresh.push(eventPopup(e));
    known.current = new Set([...(known.current ?? []), ...f.data.map((e) => e.id)]);

    // Alertas: avisa quando surge um tipo novo ou a quantidade aumenta (pagar uma conta não reavisa).
    const seen = seenAlerts();
    const grown = f.alerts.filter((a) => a.count > (seen[a.type] ?? 0));
    sessionStorage.setItem(SEEN_ALERTS_KEY, JSON.stringify(Object.fromEntries(f.alerts.map((a) => [a.type, a.count]))));
    if (grown.length > 1)
      fresh.push({ title: `${grown.length} alertas pedem atenção`, body: grown.map((a) => a.title).join(" · "), link: "/notificacoes#alertas", icon: Siren, style: SEVERITY_STYLE[grown.some((a) => a.severity === "danger") ? "danger" : "warning"].icon });
    else if (grown.length === 1) fresh.push(alertPopup(grown[0]));

    deliver(fresh, f.delivery);
  }, [deliver]);

  useEffect(() => {
    if (!enabled) return;
    const first = setTimeout(load, 0);
    const timer = setInterval(() => document.visibilityState === "visible" && load(), POLL_MS);
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener(NOTIFICATIONS_REFRESH_EVENT, load);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener(NOTIFICATIONS_REFRESH_EVENT, load);
    };
  }, [enabled, load]);

  const markAllRead = useCallback(async () => {
    if (!feed || feed.unread === 0) return;
    const upTo = feed.serverTime;
    setFeed((f) => f && { ...f, unread: 0, data: f.data.map((e) => ({ ...e, unread: false })) });
    try {
      await notificationsApi.markRead(upTo);
    } catch {
      /* na próxima consulta a contagem volta a ser a do servidor */
    }
  }, [feed]);

  const test = useCallback(
    (delivery: Delivery) => {
      const sample = { title: "Agendamento confirmado", body: "Exemplo · Corte · 14:00 · R$ 80,00 em contas a receber", link: null, icon: Bell, style: TONE_STYLE.success };
      if (delivery.browser && browserAllowed()) new Notification(sample.title, { body: sample.body, icon: "/favicon.ico" });
      deliver([sample], { ...delivery, browser: false, toast: true });
    },
    [deliver],
  );

  const badge = feed ? feed.unread + feed.alerts.filter((a) => a.severity !== "info").length : 0;

  return (
    <Ctx.Provider value={{ feed, badge, refresh: load, markAllRead, test }}>
      {children}
      <div className="pointer-events-none fixed top-20 right-4 z-[45] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2 print:hidden" aria-live="polite">
        <AnimatePresence initial={false}>
          {popups.map((p) => (
            <motion.div
              key={p.id}
              layout
              initial={{ opacity: 0, x: 40, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 40, scale: 0.96 }}
              transition={{ type: "spring", stiffness: 420, damping: 34 }}
              className="pointer-events-auto flex items-start gap-3 rounded-2xl border border-stone-200 bg-white/95 p-3.5 shadow-xl shadow-stone-900/10 backdrop-blur"
            >
              <button
                className="flex min-w-0 flex-1 items-start gap-3 text-left"
                onClick={() => {
                  dismiss(p.id);
                  if (p.link) router.push(p.link);
                }}
              >
                <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", p.style)}><p.icon className="h-[18px] w-[18px]" /></span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-stone-900">{p.title}</span>
                  <span className="mt-0.5 line-clamp-2 block text-sm text-stone-600">{p.body}</span>
                </span>
              </button>
              <button onClick={() => dismiss(p.id)} className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700" aria-label="Fechar">
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}
