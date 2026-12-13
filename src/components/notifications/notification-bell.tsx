"use client";

import { AnimatePresence, motion } from "motion/react";
import { Bell, BellOff, CheckCheck, ChevronRight, Settings2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ALERT_INFO, eventIcon, SEVERITY_STYLE, timeAgo, TONE_STYLE } from "./catalog";
import { useNotifications } from "./notification-provider";
import { cn, formatCurrency } from "@/lib/utils";

export function NotificationBell() {
  const { feed, badge, markAllRead } = useNotifications();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => Date.now());

  // Ao fechar o painel, o que foi visto passa a contar como lido.
  const close = () => {
    setOpen(false);
    markAllRead();
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
        markAllRead();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        markAllRead();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, markAllRead]);

  const go = (link: string | null) => {
    close();
    if (link) router.push(link);
  };

  const events = feed?.data.slice(0, 12) ?? [];
  const alerts = feed?.alerts ?? [];

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => {
          setNow(Date.now());
          if (open) close();
          else setOpen(true);
        }}
        className={cn("relative rounded-xl p-2 text-stone-600 transition hover:bg-stone-100", open && "bg-stone-100")}
        aria-label={badge ? `Notificações: ${badge} novas` : "Notificações"}
      >
        <motion.span key={badge} animate={badge ? { rotate: [0, -16, 14, -10, 6, 0] } : {}} transition={{ duration: 0.6 }} className="block">
          <Bell className="h-5 w-5" />
        </motion.span>
        <AnimatePresence>
          {badge > 0 && (
            <motion.span
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0 }}
              className={cn("absolute -top-0.5 -right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-bold text-white ring-2 ring-cream", alerts.some((a) => a.severity === "danger") ? "bg-red-500" : "bg-brand-600")}
            >
              {badge > 99 ? "99+" : badge}
            </motion.span>
          )}
        </AnimatePresence>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-x-3 top-16 z-40 flex max-h-[calc(100dvh-5rem)] origin-top-right flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl shadow-stone-900/15 sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-[26rem]"
          >
            <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
              <p className="font-semibold text-stone-900">Notificações</p>
              <div className="flex items-center gap-1">
                {!!feed?.unread && (
                  <button onClick={() => markAllRead()} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50">
                    <CheckCheck className="h-3.5 w-3.5" /> Marcar como lidas
                  </button>
                )}
                <Link href="/notificacoes#configuracoes" onClick={close} className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700" title="Configurar notificações" aria-label="Configurar notificações">
                  <Settings2 className="h-4 w-4" />
                </Link>
              </div>
            </div>

            <div className="scrollbar-thin flex-1 overflow-y-auto">
              {alerts.length > 0 && (
                <div className="space-y-2 p-3">
                  {alerts.map((a) => {
                    const Icon = ALERT_INFO[a.type].icon;
                    const s = SEVERITY_STYLE[a.severity];
                    return (
                      <button key={a.key} onClick={() => go(a.link)} className={cn("flex w-full items-start gap-3 rounded-xl border p-3 text-left transition hover:brightness-[0.98]", s.box)}>
                        <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", s.icon)}><Icon className="h-4 w-4" /></span>
                        <span className="min-w-0 flex-1">
                          <span className={cn("block text-sm font-semibold", s.text)}>{a.title}</span>
                          <span className="block text-xs text-stone-600">{a.body}</span>
                          {a.items.length > 0 && (
                            <span className="mt-1.5 block space-y-0.5">
                              {a.items.slice(0, 3).map((it) => (
                                <span key={it.key} className="flex justify-between gap-2 text-xs text-stone-600">
                                  <span className="truncate">{it.title}</span>
                                  {it.amountCents !== null && <span className="shrink-0 font-medium tabular-nums">{it.estimated && "~"}{formatCurrency(it.amountCents)}</span>}
                                </span>
                              ))}
                              {a.count > 3 && <span className="block text-xs text-stone-400">+ {a.count - 3} {a.count - 3 === 1 ? "outro" : "outros"}</span>}
                            </span>
                          )}
                        </span>
                        {a.link && <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-stone-400" />}
                      </button>
                    );
                  })}
                </div>
              )}

              {events.length ? (
                <ul className={cn("divide-y divide-stone-100", alerts.length > 0 && "border-t border-stone-100")}>
                  {events.map((e) => {
                    const Icon = eventIcon(e);
                    return (
                      <li key={e.id}>
                        <button onClick={() => go(e.link)} className={cn("flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-stone-50", e.unread && "bg-brand-50/40")}>
                          <span className={cn("mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", TONE_STYLE[e.tone])}><Icon className="h-4 w-4" /></span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-2 text-sm font-semibold text-stone-900">
                              {e.title}
                              {e.unread && <span className="h-2 w-2 rounded-full bg-brand-600" aria-label="não lida" />}
                            </span>
                            <span className="line-clamp-2 block text-sm text-stone-600">{e.body}</span>
                            <span className="mt-0.5 block text-xs text-stone-400">{timeAgo(e.createdAt, now)}</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                !alerts.length && (
                  <div className="flex flex-col items-center px-6 py-10 text-center">
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-stone-100 text-stone-400"><BellOff className="h-6 w-6" /></span>
                    <p className="mt-3 font-medium text-stone-800">Tudo tranquilo por aqui</p>
                    <p className="mt-1 text-sm text-stone-500">Quando alguém mexer na agenda, nos clientes ou no financeiro, você fica sabendo aqui.</p>
                  </div>
                )
              )}
            </div>

            <Link href="/notificacoes" onClick={close} className="border-t border-stone-100 px-4 py-2.5 text-center text-sm font-medium text-brand-700 hover:bg-stone-50">
              Ver todas as notificações
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
