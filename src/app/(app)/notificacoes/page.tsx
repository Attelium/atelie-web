"use client";

import { AnimatePresence, motion } from "motion/react";
import { Bell, BellRing, Check, CheckCheck, ChevronRight, Loader2, Monitor, Settings2, Siren, Volume2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { ALERT_INFO, EVENT_INFO, eventIcon, SEVERITY_STYLE, timeAgo, TONE_STYLE } from "@/components/notifications/catalog";
import { NOTIFICATIONS_REFRESH_EVENT, useNotifications } from "@/components/notifications/notification-provider";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { Badge, Card, EmptyState, ErrorState, PageHeader, Segmented } from "@/components/ui/misc";
import { SkeletonRows } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { errorMessage } from "@/lib/api/http";
import { notificationsApi, type AlertType, type EventType, type NotificationEvent, type NotificationPreferences, type PreferencesPatch } from "@/lib/api/notifications";
import { useResource } from "@/lib/hooks";
import { cn, formatCurrency, formatDate, toDateInput } from "@/lib/utils";

type Tab = "activity" | "alerts" | "settings";
const tabFromHash = (): Tab => (typeof window !== "undefined" && window.location.hash === "#configuracoes" ? "settings" : typeof window !== "undefined" && window.location.hash === "#alertas" ? "alerts" : "activity");

export default function NotificationsPage() {
  const [tab, setTab] = useState<Tab>(tabFromHash);
  const { feed, badge } = useNotifications();

  useEffect(() => {
    const onHash = () => setTab(tabFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const alertsCount = feed?.alerts.length ?? 0;

  return (
    <>
      <PageHeader icon={<Bell className="h-6 w-6" />} title="Notificações" description="O que está acontecendo no sistema e o que precisa da sua atenção." />
      <div className="scrollbar-thin mb-5 overflow-x-auto">
        <Segmented
          id="notif-tab"
          value={tab}
          onChange={(t) => {
            setTab(t);
            history.replaceState(null, "", t === "settings" ? "#configuracoes" : t === "alerts" ? "#alertas" : location.pathname);
          }}
          options={[
            { value: "activity", label: `Atividades${feed?.unread ? ` (${feed.unread})` : ""}`, icon: <BellRing /> },
            { value: "alerts", label: `Alertas${alertsCount ? ` (${alertsCount})` : ""}`, icon: <Siren /> },
            { value: "settings", label: "Configurações", icon: <Settings2 /> },
          ]}
        />
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
          {tab === "activity" && <Activity />}
          {tab === "alerts" && <Alerts />}
          {tab === "settings" && <SettingsPanel />}
        </motion.div>
      </AnimatePresence>
      <span className="sr-only" aria-live="polite">{badge} notificações</span>
    </>
  );
}

/* ---------- atividades ---------- */

function dayTitle(day: string) {
  const today = toDateInput(new Date());
  const yesterday = toDateInput(new Date(Date.now() - 86_400_000));
  if (day === today) return "Hoje";
  if (day === yesterday) return "Ontem";
  return new Date(`${day}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
}

function Activity() {
  const router = useRouter();
  const { markAllRead } = useNotifications();
  const first = useResource(() => notificationsApi.feed({ limit: 30 }), []);
  const [more, setMore] = useState<NotificationEvent[]>([]);
  const [hasMore, setHasMore] = useState<boolean | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [type, setType] = useState<EventType | "">("");
  const [now] = useState(() => Date.now());

  const events = [...(first.data?.data ?? []), ...more];
  const canLoadMore = hasMore ?? first.data?.hasMore ?? false;
  const visible = events.filter((e) => !type || e.type === type);
  const types = [...new Set(events.map((e) => e.type).filter(Boolean))] as EventType[];
  const unread = events.filter((e) => e.unread).length;

  async function loadMore() {
    const last = events.at(-1);
    if (!last) return;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const page = await notificationsApi.feed({ limit: 30, before: last.createdAt, beforeId: last.id });
      setMore((m) => [...m, ...page.data]);
      setHasMore(page.hasMore);
    } catch (e) {
      setMoreError(errorMessage(e));
    } finally {
      setLoadingMore(false);
    }
  }

  async function readAll() {
    await markAllRead();
    first.setData((d) => d && { ...d, unread: 0, data: d.data.map((e) => ({ ...e, unread: false })) });
    setMore((m) => m.map((e) => ({ ...e, unread: false })));
  }

  const byDay = new Map<string, NotificationEvent[]>();
  for (const e of visible) {
    const d = toDateInput(new Date(e.createdAt));
    byDay.set(d, [...(byDay.get(d) ?? []), e]);
  }

  if (first.loading) return <Card className="p-5"><SkeletonRows rows={6} /></Card>;
  if (first.error) return <Card><ErrorState message={first.error} onRetry={() => first.reload()} /></Card>;
  if (!events.length)
    return (
      <Card>
        <EmptyState icon={<Bell />} title="Nenhuma atividade ainda" description="Quando outras pessoas da equipe criarem, alterarem ou excluírem algo, aparece aqui. Ajuste o que você quer receber em Configurações." />
      </Card>
    );

  return (
    <div className="space-y-5">
      <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          <Chip active={!type} onClick={() => setType("")}>Todas</Chip>
          {types.map((t) => (
            <Chip key={t} active={type === t} onClick={() => setType(t)}>{EVENT_INFO[t].label}</Chip>
          ))}
        </div>
        {unread > 0 && <Button size="sm" variant="outline" onClick={readAll}><CheckCheck className="h-4 w-4" /> Marcar todas como lidas</Button>}
      </Card>

      {[...byDay.entries()].map(([day, list]) => (
        <section key={day}>
          <h3 className="mb-2 px-1 text-xs font-semibold tracking-wide text-stone-500 uppercase">{dayTitle(day)}</h3>
          <Card className="divide-y divide-stone-100 overflow-hidden">
            {list.map((e) => {
              const Icon = eventIcon(e);
              return (
                <button key={e.id} onClick={() => e.link && router.push(e.link)} className={cn("flex w-full items-start gap-3 px-4 py-3.5 text-left transition sm:px-5", e.link && "hover:bg-stone-50", e.unread && "bg-brand-50/40")}>
                  <span className={cn("mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", TONE_STYLE[e.tone])}><Icon className="h-[18px] w-[18px]" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2 font-semibold text-stone-900">
                      {e.title}
                      {e.unread && <Badge tone="brand">nova</Badge>}
                      {e.support && <Badge tone="blue">Suporte</Badge>}
                    </span>
                    <span className="block text-sm text-stone-600">{e.body}</span>
                  </span>
                  <span className="shrink-0 text-xs text-stone-400">{timeAgo(e.createdAt, now)}</span>
                  {e.link && <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-stone-300" />}
                </button>
              );
            })}
          </Card>
        </section>
      ))}
      {!visible.length && <p className="py-6 text-center text-sm text-stone-400">Nada desse tipo nas atividades carregadas.</p>}

      {canLoadMore && (
        <div className="flex flex-col items-center gap-2">
          {moreError && <p className="text-sm text-red-600">{moreError}</p>}
          <Button variant="outline" loading={loadingMore} onClick={loadMore}>Carregar mais antigas</Button>
        </div>
      )}
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={cn("rounded-full border px-3 py-1 text-sm transition", active ? "border-brand-300 bg-brand-50 font-medium text-brand-800" : "border-stone-200 text-stone-600 hover:bg-stone-50")}>
      {children}
    </button>
  );
}

/* ---------- alertas ---------- */

function Alerts() {
  const { feed } = useNotifications();
  const router = useRouter();
  if (!feed) return <Card className="p-5"><SkeletonRows rows={3} /></Card>;
  if (!feed.alerts.length)
    return (
      <Card>
        <EmptyState icon={<Check />} title="Nada pedindo atenção" description="Sem contas vencidas, valores atrasados ou atendimentos começando agora. Os alertas aparecem aqui sozinhos e somem quando o problema é resolvido." />
      </Card>
    );
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {feed.alerts.map((a) => {
        const Icon = ALERT_INFO[a.type].icon;
        const s = SEVERITY_STYLE[a.severity];
        return (
          <Card key={a.key} className={cn("border p-5", s.box)}>
            <div className="flex items-start gap-3">
              <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", s.icon)}><Icon className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1">
                <p className={cn("font-semibold", s.text)}>{a.title}</p>
                <p className="text-sm text-stone-600">{a.body}</p>
              </div>
            </div>
            {a.items.length > 0 && (
              <ul className="mt-4 divide-y divide-stone-200/60 rounded-xl bg-white/70">
                {a.items.map((it) => (
                  <li key={it.key} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-stone-800">{it.title}</span>
                      {(it.subtitle || it.dueDate) && <span className="block truncate text-xs text-stone-500">{[it.subtitle, it.dueDate && `vence ${formatDate(`${it.dueDate}T12:00:00`, { day: "2-digit", month: "short" })}`].filter(Boolean).join(" · ")}</span>}
                    </span>
                    {it.amountCents !== null && <span className="shrink-0 font-semibold text-stone-900 tabular-nums">{it.estimated && "~ "}{formatCurrency(it.amountCents)}</span>}
                  </li>
                ))}
                {a.count > a.items.length && <li className="px-3 py-2 text-xs text-stone-500">+ {a.count - a.items.length} outros</li>}
              </ul>
            )}
            {a.link && (
              <Button size="sm" variant="secondary" className="mt-4" onClick={() => router.push(a.link!)}>
                Resolver agora <ChevronRight className="h-4 w-4" />
              </Button>
            )}
          </Card>
        );
      })}
    </div>
  );
}

/* ---------- configurações ---------- */

type Permission = NotificationPermission | "unsupported";

function SettingsPanel() {
  const toast = useToast();
  const { test } = useNotifications();
  const { user } = useAuth();
  const settings = useResource(() => notificationsApi.settings(), []);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [permission, setPermission] = useState<Permission>(() => (typeof Notification === "undefined" ? "unsupported" : Notification.permission));

  const prefs = settings.data;

  async function save(patch: PreferencesPatch, optimistic: (p: NotificationPreferences) => NotificationPreferences) {
    if (!prefs) return;
    const before = prefs;
    settings.setData(optimistic(prefs));
    setSaving(true);
    try {
      const saved = await notificationsApi.saveSettings(patch);
      settings.setData(saved);
      setSaved(true);
      window.dispatchEvent(new Event(NOTIFICATIONS_REFRESH_EVENT));
    } catch (e) {
      settings.setData(before);
      toast({ kind: "error", title: "Não foi possível salvar", description: errorMessage(e) });
    } finally {
      setSaving(false);
    }
  }

  const setEvent = (k: EventType, v: boolean) => save({ events: { [k]: v } }, (p) => ({ ...p, events: { ...p.events, [k]: v } }));
  const setAlert = (k: AlertType, v: boolean) => save({ alerts: { [k]: v } }, (p) => ({ ...p, alerts: { ...p.alerts, [k]: v } }));
  const setField = <K extends "billsDaysAhead" | "upcomingMinutes" | "includeOwn" | "toast" | "sound" | "browser">(k: K, v: NotificationPreferences[K]) => save({ [k]: v } as PreferencesPatch, (p) => ({ ...p, [k]: v }));

  async function toggleBrowser(on: boolean) {
    if (!on) return setField("browser", false);
    if (permission === "unsupported") return toast({ kind: "error", title: "Este navegador não tem notificações" });
    let result: NotificationPermission = Notification.permission;
    if (result === "default") result = await Notification.requestPermission();
    setPermission(result);
    if (result !== "granted") return toast({ kind: "error", title: "Permissão negada pelo navegador", description: "Libere as notificações para este site no cadeado ao lado do endereço e tente de novo." });
    setField("browser", true);
  }

  if (settings.loading) return <Card className="p-5"><SkeletonRows rows={8} /></Card>;
  if (settings.error || !prefs) return <Card><ErrorState message={settings.error ?? "Erro"} onRetry={() => settings.reload()} /></Card>;

  const eventKeys = (Object.keys(EVENT_INFO) as EventType[]).filter((k) => k in prefs.events);
  const alertKeys = (Object.keys(ALERT_INFO) as AlertType[]).filter((k) => k in prefs.alerts);
  const hasBills = "bills_due" in prefs.alerts;

  return (
    <div className="space-y-5">
      <div className="flex h-5 items-center justify-end gap-1.5 text-xs text-stone-500">
        {saving ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Salvando…</> : saved ? <><Check className="h-3.5 w-3.5 text-emerald-600" /> Salvo automaticamente</> : <span>As mudanças são salvas na hora · valem só para {user?.name.split(" ")[0] ?? "você"}</span>}
      </div>

      <Section title="Como avisar" description="Onde as notificações aparecem enquanto você usa o sistema.">
        <Toggle icon={Bell} label="Aviso na tela" description="Um cartão aparece no canto da tela, em qualquer página que você estiver." checked={prefs.toast} onChange={(v) => setField("toast", v)} />
        <Toggle
          icon={Monitor}
          label="Notificação do navegador"
          description={permission === "denied" ? "Bloqueada pelo navegador — libere no cadeado ao lado do endereço do site." : "Avisa mesmo com a aba minimizada ou em outra janela."}
          checked={prefs.browser && permission === "granted"}
          onChange={toggleBrowser}
        />
        <Toggle icon={Volume2} label="Som" description="Um toque curto quando chega algo novo." checked={prefs.sound} onChange={(v) => setField("sound", v)} />
        <div className="flex justify-end pt-1">
          <Button size="sm" variant="outline" onClick={() => test({ toast: true, browser: prefs.browser, sound: prefs.sound })}><BellRing className="h-4 w-4" /> Testar notificação</Button>
        </div>
      </Section>

      <Section title="Alertas" description="Situações que precisam de atenção. Ficam no sino até serem resolvidas.">
        {alertKeys.map((k) => (
          <Toggle key={k} icon={ALERT_INFO[k].icon} label={ALERT_INFO[k].label} description={ALERT_INFO[k].description} checked={!!prefs.alerts[k]} onChange={(v) => setAlert(k, v)}>
            {k === "bills_due" && prefs.alerts.bills_due && (
              <Select aria-label="Antecedência" className="h-9 w-48 text-sm" value={prefs.billsDaysAhead} onChange={(e) => setField("billsDaysAhead", Number(e.target.value))}>
                <option value={0}>No dia do vencimento</option>
                {[1, 2, 3, 5, 7, 10, 15].map((d) => <option key={d} value={d}>Até {d} {d === 1 ? "dia" : "dias"} antes</option>)}
              </Select>
            )}
            {k === "appointments_upcoming" && prefs.alerts.appointments_upcoming && (
              <Select aria-label="Antecedência" className="h-9 w-48 text-sm" value={prefs.upcomingMinutes} onChange={(e) => setField("upcomingMinutes", Number(e.target.value))}>
                {[15, 30, 60, 120, 240].map((m) => <option key={m} value={m}>{m < 60 ? `${m} minutos antes` : `${m / 60} ${m === 60 ? "hora" : "horas"} antes`}</option>)}
              </Select>
            )}
          </Toggle>
        ))}
        {!hasBills && <p className="px-1 text-xs text-stone-400">Alertas financeiros ficam disponíveis para proprietário(a) e administradores.</p>}
      </Section>

      <Section title="Atividades da equipe" description="Avisos quando alguém cria, altera ou exclui algo no sistema.">
        {eventKeys.map((k) => (
          <Toggle key={k} icon={EVENT_INFO[k].icon} label={EVENT_INFO[k].label} description={EVENT_INFO[k].description} checked={!!prefs.events[k]} onChange={(v) => setEvent(k, v)} />
        ))}
        <div className="border-t border-stone-100 pt-2">
          <Toggle icon={CheckCheck} label="Incluir o que eu mesmo faço" description="Por padrão você só é avisado do que outras pessoas fazem." checked={prefs.includeOwn} onChange={(v) => setField("includeOwn", v)} />
        </div>
      </Section>
    </div>
  );
}

function Section({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <Card className="p-5">
      <h3 className="font-semibold text-stone-900">{title}</h3>
      <p className="mb-3 text-sm text-stone-500">{description}</p>
      <div className="space-y-1">{children}</div>
    </Card>
  );
}

function Toggle({ icon: Icon, label, description, checked, onChange, children }: { icon: React.ElementType; label: string; description: string; checked: boolean; onChange: (v: boolean) => void; children?: React.ReactNode }) {
  return (
    <div className="rounded-xl px-1 py-2.5">
      <div className="flex items-center gap-3">
        <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors", checked ? "bg-brand-50 text-brand-700" : "bg-stone-100 text-stone-400")}><Icon className="h-[18px] w-[18px]" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-stone-900">{label}</p>
          <p className="text-sm text-stone-500">{description}</p>
        </div>
        <Switch checked={checked} onChange={onChange} label={label} />
      </div>
      {children && <div className="mt-2 pl-12">{children}</div>}
    </div>
  );
}
