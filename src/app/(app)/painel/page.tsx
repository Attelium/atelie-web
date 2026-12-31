"use client";

import { motion } from "motion/react";
import { ArrowRight, CalendarCheck, CalendarDays, CalendarPlus, Check, Clock, PartyPopper, Scissors, UserPlus, Users, Wallet } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { Avatar, Badge, Card, CountUp, ErrorState } from "@/components/ui/misc";
import { Skeleton, SkeletonCards } from "@/components/ui/skeleton";
import { appointmentsApi } from "@/lib/api/appointments";
import { clientsApi } from "@/lib/api/clients";
import { financeApi } from "@/lib/api/finance";
import { servicesApi } from "@/lib/api/services";
import { useResource } from "@/lib/hooks";
import { STATUS, SERVICE_COLORS } from "@/lib/labels";
import { addDays, cn, formatCurrency, formatTime, greeting, startOfDay } from "@/lib/utils";

export default function DashboardPage() {
  const { user, can, businessName } = useAuth();
  const showFinance = can("finance.view");
  const ownOnly = !can("appointments.viewAll");

  const { data, loading, error, reload } = useResource(async () => {
    const today = startOfDay(new Date());
    const now = new Date();
    const [clients, services, appts, week, finance] = await Promise.all([
      clientsApi.list(),
      servicesApi.list(),
      appointmentsApi.list({ from: today.toISOString(), to: addDays(today, 1).toISOString(), professionalId: ownOnly ? user?.id : undefined }),
      appointmentsApi.list({ from: today.toISOString(), to: addDays(today, 7).toISOString(), professionalId: ownOnly ? user?.id : undefined }),
      showFinance ? financeApi.summary({ from: new Date(now.getFullYear(), now.getMonth(), 1).toISOString(), to: new Date(now.getFullYear(), now.getMonth() + 1, 1).toISOString() }) : Promise.resolve(null),
    ]);
    return { clients, services, appts, week, finance };
  });

  const firstName = user?.name.split(" ")[0] ?? "";
  const todayLabel = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  const activeToday = data?.appts.filter((a) => a.status !== "cancelled") ?? [];
  const pendingToday = activeToday.filter((a) => a.status === "scheduled" || a.status === "confirmed");
  const clientName = (id: string) => data?.clients.find((c) => c.id === id)?.name ?? "Cliente";
  const service = (id: string) => data?.services.find((s) => s.id === id);

  const stats = data && [
    { label: "Atendimentos hoje", value: activeToday.length, icon: CalendarCheck, tone: "bg-brand-50 text-brand-700", href: "/agenda" },
    { label: "Próximos 7 dias", value: data.week.filter((a) => a.status !== "cancelled").length, icon: CalendarDays, tone: "bg-sky-50 text-sky-700", href: "/agenda" },
    { label: "Clientes", value: data.clients.length, icon: Users, tone: "bg-amber-50 text-amber-700", href: "/clientes" },
    showFinance && data.finance
      ? { label: "Saldo do mês", value: data.finance.balanceCents, icon: Wallet, tone: "bg-emerald-50 text-emerald-700", href: "/financeiro", money: true }
      : { label: "Serviços ativos", value: data.services.filter((s) => s.active).length, icon: Scissors, tone: "bg-emerald-50 text-emerald-700", href: "/servicos" },
  ];

  const onboarding = data && [
    { done: data.services.length > 0, label: "Cadastre seus serviços", href: "/servicos", show: can("services.manage") },
    { done: data.clients.length > 0, label: "Cadastre seu primeiro cliente", href: "/clientes", show: can("clients.create") },
    { done: data.week.length > 0, label: "Marque um horário na agenda", href: "/agenda", show: can("appointments.manage") },
  ].filter((s) => s.show);
  const showOnboarding = onboarding && onboarding.length > 0 && onboarding.some((s) => !s.done);

  return (
    <div className="space-y-6">
      {/* Saudação */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-700 via-brand-800 to-brand-950 p-6 text-white sm:p-8">
        <div className="absolute inset-0 opacity-10 [background-image:radial-gradient(white_1px,transparent_1px)] [background-size:18px_18px]" />
        <motion.div className="absolute -top-20 -right-10 h-64 w-64 rounded-full bg-brand-400/30 blur-3xl" animate={{ scale: [1, 1.2, 1] }} transition={{ duration: 7, repeat: Infinity }} />
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm text-brand-200 first-letter:uppercase">{todayLabel}</p>
            <h1 className="mt-1 font-display text-3xl font-semibold sm:text-4xl">{greeting()}, {firstName}!</h1>
            <p className="mt-2 max-w-md text-brand-100">
              {loading ? "Carregando o resumo do dia…" : error ? "Não conseguimos carregar o resumo do dia." : pendingToday.length ? `Você tem ${pendingToday.length} ${pendingToday.length === 1 ? "atendimento" : "atendimentos"} pela frente hoje no ${businessName}.` : "Nenhum atendimento pendente hoje. Que tal organizar a semana?"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {can("appointments.manage") && <Link href="/agenda?novo=1"><Button className="bg-white text-brand-800 hover:bg-brand-50"><CalendarPlus className="h-4 w-4" /> Marcar horário</Button></Link>}
            {can("clients.create") && <Link href="/clientes?novo=1"><Button className="bg-white/15 text-white hover:bg-white/25"><UserPlus className="h-4 w-4" /> Novo cliente</Button></Link>}
          </div>
        </div>
      </motion.div>

      {error ? (
        <Card><ErrorState message={error} onRetry={() => reload()} /></Card>
      ) : (
        <>
          {/* Números */}
          {loading || !stats ? (
            <SkeletonCards />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
              {stats.map((s, i) => (
                <motion.div key={s.label} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 + i * 0.06 }} whileHover={{ y: -3 }}>
                  <Link href={s.href}>
                    <Card className="group p-4 transition-shadow hover:shadow-md sm:p-5">
                      <div className="flex items-start justify-between">
                        <div className={cn("flex h-10 w-10 items-center justify-center rounded-xl", s.tone)}><s.icon className="h-5 w-5" /></div>
                        <ArrowRight className="h-4 w-4 -translate-x-1 text-stone-300 opacity-0 transition group-hover:translate-x-0 group-hover:opacity-100" />
                      </div>
                      <p className="mt-4 text-sm text-stone-500">{s.label}</p>
                      <p className="mt-0.5 font-display text-xl font-semibold whitespace-nowrap text-stone-900 sm:text-2xl">
                        <CountUp value={s.value} format={"money" in s && s.money ? (n) => formatCurrency(Math.round(n)) : undefined} />
                      </p>
                    </Card>
                  </Link>
                </motion.div>
              ))}
            </div>
          )}

          <div className="grid gap-5 xl:grid-cols-3 [&>*]:min-w-0">
            {/* Hoje */}
            <Card className="xl:col-span-2">
              <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4">
                <div>
                  <h2 className="font-semibold text-stone-900">Agenda de hoje</h2>
                  <p className="text-sm text-stone-500">{ownOnly ? "Seus atendimentos" : "Todos os profissionais"}</p>
                </div>
                <Link href="/agenda" className="flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">Ver agenda <ArrowRight className="h-4 w-4" /></Link>
              </div>
              {loading ? (
                <div className="space-y-3 p-5">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 w-full rounded-xl" />)}</div>
              ) : !activeToday.length ? (
                <div className="flex flex-col items-center px-6 py-12 text-center">
                  <motion.div animate={{ rotate: [0, -10, 10, 0] }} transition={{ duration: 2, repeat: Infinity, repeatDelay: 1 }} className="mb-3 text-brand-500"><PartyPopper className="h-10 w-10" /></motion.div>
                  <p className="font-medium text-stone-800">Agenda livre hoje</p>
                  <p className="text-sm text-stone-500">Aproveite para divulgar seus horários.</p>
                </div>
              ) : (
                <ul className="divide-y divide-stone-100">
                  {activeToday.map((a, i) => {
                    const svc = service(a.serviceId);
                    const past = new Date(a.endsAt) < new Date();
                    return (
                      <motion.li key={a.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }} className={cn("flex items-center gap-4 px-5 py-3.5", past && a.status !== "completed" && "bg-amber-50/40")}>
                        <div className="w-14 text-center">
                          <p className="font-display text-lg font-semibold text-stone-900">{formatTime(a.startsAt)}</p>
                        </div>
                        <span className={cn("h-10 w-1 rounded-full", svc ? SERVICE_COLORS[svc.color].dot : "bg-stone-300")} />
                        <Avatar name={clientName(a.clientId)} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-stone-900">{clientName(a.clientId)}</p>
                          <p className="truncate text-sm text-stone-500">{svc?.name}</p>
                        </div>
                        <Badge tone={STATUS[a.status].tone}>{STATUS[a.status].label}</Badge>
                      </motion.li>
                    );
                  })}
                </ul>
              )}
            </Card>

            <div className="space-y-5">
              {showOnboarding && (
                <Card className="p-5">
                  <h2 className="font-semibold text-stone-900">Primeiros passos</h2>
                  <p className="mb-4 text-sm text-stone-500">Deixe tudo pronto em poucos minutos.</p>
                  <div className="mb-4 h-2 overflow-hidden rounded-full bg-stone-100">
                    <motion.div className="h-full rounded-full bg-emerald-500" initial={{ width: 0 }} animate={{ width: `${(onboarding!.filter((s) => s.done).length / onboarding!.length) * 100}%` }} transition={{ duration: 0.8 }} />
                  </div>
                  <ul className="space-y-2">
                    {onboarding!.map((s) => (
                      <li key={s.label}>
                        <Link href={s.href} className={cn("flex items-center gap-3 rounded-xl p-2.5 transition-colors", s.done ? "text-stone-400" : "hover:bg-stone-50")}>
                          <span className={cn("flex h-6 w-6 items-center justify-center rounded-full border-2", s.done ? "border-emerald-500 bg-emerald-500 text-white" : "border-stone-300")}>{s.done && <Check className="h-3.5 w-3.5" />}</span>
                          <span className={cn("flex-1 text-sm font-medium", s.done ? "line-through" : "text-stone-800")}>{s.label}</span>
                          {!s.done && <ArrowRight className="h-4 w-4 text-stone-400" />}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}

              {showFinance && (
                <Card className="p-5">
                  <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-stone-900">Este mês</h2>
                    <Link href="/financeiro" className="text-sm font-medium text-brand-700 hover:underline">Detalhes</Link>
                  </div>
                  {loading || !data?.finance ? (
                    <div className="mt-4 space-y-3"><Skeleton className="h-8 w-2/3" /><Skeleton className="h-3 w-full" /><Skeleton className="h-3 w-4/5" /></div>
                  ) : (
                    <>
                      <p className="mt-3 text-sm text-stone-500">Entradas</p>
                      <p className="font-display text-3xl font-semibold text-stone-900"><CountUp value={data.finance.incomeCents} format={(n) => formatCurrency(Math.round(n))} /></p>
                      <div className="mt-4 space-y-2 border-t border-stone-100 pt-4 text-sm">
                        <p className="flex justify-between"><span className="text-stone-500">Saídas</span><span className="font-medium text-stone-900">{formatCurrency(data.finance.expenseCents)}</span></p>
                        <p className="flex justify-between"><span className="text-stone-500">Saldo</span><span className={cn("font-medium", data.finance.balanceCents >= 0 ? "text-emerald-700" : "text-red-600")}>{formatCurrency(data.finance.balanceCents)}</span></p>
                        <p className="flex justify-between"><span className="text-stone-500">A receber</span><span className="font-medium text-amber-700">{formatCurrency(data.finance.pendingCents)}</span></p>
                      </div>
                    </>
                  )}
                </Card>
              )}

              {!showFinance && (
                <Card className="p-5">
                  <div className="flex items-center gap-2 text-stone-900"><Clock className="h-5 w-5 text-brand-600" /><h2 className="font-semibold">Próximo atendimento</h2></div>
                  {loading ? <Skeleton className="mt-4 h-12 w-full" /> : (() => {
                    const next = data?.week.find((a) => new Date(a.startsAt) > new Date() && (a.status === "scheduled" || a.status === "confirmed"));
                    return next ? (
                      <div className="mt-4 flex items-center gap-3">
                        <Avatar name={clientName(next.clientId)} />
                        <div>
                          <p className="font-medium text-stone-900">{clientName(next.clientId)}</p>
                          <p className="text-sm text-stone-500">{new Date(next.startsAt).toLocaleDateString("pt-BR", { weekday: "short", day: "numeric" })} às {formatTime(next.startsAt)} · {service(next.serviceId)?.name}</p>
                        </div>
                      </div>
                    ) : <p className="mt-3 text-sm text-stone-500">Nada marcado para os próximos dias.</p>;
                  })()}
                </Card>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
