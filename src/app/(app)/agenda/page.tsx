"use client";

import { AnimatePresence, motion } from "motion/react";
import { Ban, CalendarDays, CalendarX2, Check, CheckCheck, ChevronLeft, ChevronRight, MessageCircle, Pencil, Plus, Trash2, Undo2, UserX } from "lucide-react";
import { useMemo, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { RequirePermission } from "@/components/auth/require-permission";
import { AppointmentForm } from "@/components/agenda/appointment-form";
import { Button } from "@/components/ui/button";
import { Avatar, Badge, Card, EmptyState, ErrorState, PageHeader, listItem } from "@/components/ui/misc";
import { Skeleton } from "@/components/ui/skeleton";
import { useConfirm } from "@/components/ui/confirm";
import { useToast } from "@/components/ui/toast";
import { appointmentsApi } from "@/lib/api/appointments";
import { clientsApi } from "@/lib/api/clients";
import { errorMessage } from "@/lib/api/http";
import { servicesApi } from "@/lib/api/services";
import { teamApi } from "@/lib/api/team";
import type { Appointment, AppointmentStatus } from "@/lib/api/types";
import { useOpenFromUrl, useResource } from "@/lib/hooks";
import { SERVICE_COLORS, STATUS, formatDuration } from "@/lib/labels";
import { addDays, cn, formatCurrency, formatTime, sameDay, startOfDay, whatsappLink } from "@/lib/utils";

export default function AgendaPage() {
  return (
    <RequirePermission permission="appointments.view">
      <Agenda />
    </RequirePermission>
  );
}

function startOfWeek(d: Date) {
  const s = startOfDay(d);
  return addDays(s, -((s.getDay() + 6) % 7)); // segunda-feira
}

function Agenda() {
  const { user, can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const manage = can("appointments.manage");
  const viewAll = can("appointments.viewAll");

  const [selected, setSelected] = useState(() => startOfDay(new Date()));
  const [pro, setPro] = useState<string>("");
  const [form, setForm] = useState<{ open: boolean; appt: Appointment | null }>({ open: false, appt: null });
  const weekStart = startOfWeek(selected);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  const lookups = useResource(() => Promise.all([clientsApi.list(), servicesApi.list(), teamApi.list()]));
  const [clients = [], services = [], team = []] = lookups.data ?? [];
  const professionals = team.filter((t) => t.active && t.role !== "employee");

  const professionalFilter = viewAll ? pro || undefined : user?.id;
  const appts = useResource(
    () => appointmentsApi.list({ from: weekStart.toISOString(), to: addDays(weekStart, 7).toISOString(), professionalId: professionalFilter }),
    [weekStart.getTime(), professionalFilter],
  );

  const dayList = useMemo(() => (appts.data ?? []).filter((a) => sameDay(new Date(a.startsAt), selected)), [appts.data, selected]);
  const byId = <T extends { id: string }>(arr: T[], id: string) => arr.find((x) => x.id === id);

  // Atalho do Painel: abre o formulário quando clientes, serviços e equipe já carregaram.
  useOpenFromUrl(manage && !!lookups.data, () => setForm({ open: true, appt: null }));

  async function setStatus(a: Appointment, status: AppointmentStatus) {
    appts.setData((d) => d?.map((x) => (x.id === a.id ? { ...x, status } : x)));
    try {
      await appointmentsApi.setStatus(a.id, status);
      const value = formatCurrency(a.priceCents);
      if (a.status === "completed") toast({ kind: "info", title: "Conclusão desfeita", description: `${value} voltou para contas a receber.` });
      else if (status === "completed") toast({ kind: "success", title: "Atendimento concluído", description: `${value} recebido e lançado no financeiro.` });
      else if (status === "confirmed") toast({ kind: "success", title: "Agendamento confirmado", description: `${value} entrou em contas a receber.` });
      else if (status === "scheduled") toast({ kind: "success", title: "Horário de volta na agenda" });
      else if (a.status === "confirmed" && (status === "cancelled" || status === "no_show")) toast({ kind: "info", title: status === "cancelled" ? "Agendamento cancelado" : "Marcado como “não veio”", description: `Os ${value} a receber foram cancelados.` });
    } catch (e) {
      appts.setData((d) => d?.map((x) => (x.id === a.id ? a : x)));
      toast({ kind: "error", title: "Não foi possível atualizar", description: errorMessage(e) });
    }
  }

  async function remove(a: Appointment) {
    if (!(await confirm({ title: "Apagar horário?", description: "O horário será removido da agenda. Se a pessoa só desmarcou, prefira “Cancelar” para manter o histórico.", confirmLabel: "Apagar", danger: true }))) return;
    try {
      await appointmentsApi.remove(a.id);
      appts.setData((d) => d?.filter((x) => x.id !== a.id));
    } catch (e) {
      toast({ kind: "error", title: "Não foi possível apagar", description: errorMessage(e) });
    }
  }

  const dayTotal = dayList.filter((a) => a.status !== "cancelled" && a.status !== "no_show").reduce((s, a) => s + a.priceCents, 0);
  const monthLabel = selected.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

  return (
    <>
      <PageHeader
        icon={<CalendarDays className="h-6 w-6" />}
        title="Agenda"
        description={viewAll ? "Todos os horários do seu negócio." : "Seus horários."}
        actions={manage && <Button onClick={() => setForm({ open: true, appt: null })}><Plus className="h-4 w-4" /> Marcar horário</Button>}
      />

      <Card className="mb-5 p-4">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" onClick={() => setSelected(addDays(selected, -7))} aria-label="Semana anterior"><ChevronLeft className="h-5 w-5" /></Button>
            <Button variant="ghost" size="icon" onClick={() => setSelected(addDays(selected, 7))} aria-label="Próxima semana"><ChevronRight className="h-5 w-5" /></Button>
          </div>
          <h2 className="font-display text-lg font-semibold text-stone-900 first-letter:uppercase">{monthLabel}</h2>
          {!sameDay(selected, new Date()) && <Button variant="secondary" size="sm" onClick={() => setSelected(startOfDay(new Date()))}>Hoje</Button>}
          <div className="flex-1" />
          {viewAll && professionals.length > 0 && (
            <select value={pro} onChange={(e) => setPro(e.target.value)} className="h-9 rounded-lg border border-stone-200 bg-white px-3 text-sm" aria-label="Filtrar por profissional">
              <option value="">Todos os profissionais</option>
              {professionals.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          )}
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {days.map((d) => {
            const active = sameDay(d, selected);
            const today = sameDay(d, new Date());
            const count = (appts.data ?? []).filter((a) => sameDay(new Date(a.startsAt), d) && a.status !== "cancelled").length;
            return (
              <button key={d.toISOString()} onClick={() => setSelected(d)} className="relative flex flex-col items-center rounded-2xl py-2.5 transition-colors hover:bg-stone-50">
                {active && <motion.span layoutId="day-pill" className="absolute inset-0 rounded-2xl bg-brand-700 shadow-md shadow-brand-900/20" transition={{ type: "spring", stiffness: 450, damping: 34 }} />}
                <span className={cn("relative text-[11px] font-medium uppercase", active ? "text-brand-100" : "text-stone-400")}>{d.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "")}</span>
                <span className={cn("relative mt-0.5 font-display text-xl font-semibold", active ? "text-white" : today ? "text-brand-700" : "text-stone-800")}>{d.getDate()}</span>
                <span className="relative mt-1 flex h-1.5 gap-0.5">
                  {Array.from({ length: Math.min(count, 4) }).map((_, i) => <span key={i} className={cn("h-1.5 w-1.5 rounded-full", active ? "bg-brand-200" : "bg-brand-400")} />)}
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="font-semibold text-stone-800 first-letter:uppercase">{selected.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}</h3>
        {!appts.loading && dayList.length > 0 && <p className="text-sm text-stone-500">{dayList.length} {dayList.length === 1 ? "horário" : "horários"} · previsão {formatCurrency(dayTotal)}</p>}
      </div>

      {appts.loading || lookups.loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Card key={i} className="flex gap-4 p-4">
              <Skeleton className="h-12 w-14" />
              <div className="flex-1 space-y-2"><Skeleton className="h-4 w-1/3" /><Skeleton className="h-3 w-1/4" /></div>
            </Card>
          ))}
        </div>
      ) : appts.error || lookups.error ? (
        <Card><ErrorState message={appts.error ?? lookups.error ?? ""} onRetry={() => { lookups.reload(); appts.reload(); }} /></Card>
      ) : !dayList.length ? (
        <Card>
          <EmptyState icon={<CalendarX2 />} title="Dia livre" description="Nenhum horário marcado para este dia." action={manage && <Button variant="secondary" onClick={() => setForm({ open: true, appt: null })}><Plus className="h-4 w-4" /> Marcar horário</Button>} />
        </Card>
      ) : (
        <ul className="space-y-3">
          <AnimatePresence mode="popLayout">
            {dayList.map((a, i) => {
              const client = byId(clients, a.clientId);
              const svc = byId(services, a.serviceId);
              const professional = byId(team, a.professionalId);
              const st = STATUS[a.status];
              const done = a.status === "completed" || a.status === "cancelled" || a.status === "no_show";
              const msg = encodeURIComponent(`Olá, ${client?.name.split(" ")[0] ?? ""}! Passando para lembrar do seu horário de ${svc?.name ?? "atendimento"} ${sameDay(new Date(a.startsAt), new Date()) ? "hoje" : `no dia ${new Date(a.startsAt).toLocaleDateString("pt-BR")}`} às ${formatTime(a.startsAt)}. Até lá!`);
              return (
                <motion.li key={a.id} layout custom={i} variants={listItem} initial="hidden" animate="show" exit={{ opacity: 0, scale: 0.96 }} className="relative flex gap-3 sm:gap-4">
                  <div className="flex w-12 shrink-0 flex-col items-center pt-3 sm:w-[5.2rem] sm:py-2">
                    <span className="font-display text-base font-semibold text-stone-900 sm:text-lg">{formatTime(a.startsAt)}</span>
                    <span className="text-xs text-stone-400">{svc ? formatDuration(svc.durationMinutes) : ""}</span>
                  </div>
                  <Card className={cn("min-w-0 flex-1 border-l-4 p-3.5 sm:p-4", svc ? SERVICE_COLORS[svc.color].border : "border-l-stone-300", done && "bg-stone-50/60")}>
                    <div className="flex flex-wrap items-start gap-3">
                      <Avatar name={client?.name ?? "?"} size="sm" className="hidden sm:flex" />
                      <div className="min-w-0 flex-1">
                        <p className={cn("font-semibold text-stone-900", a.status === "cancelled" && "line-through decoration-stone-400")}>{client?.name ?? "Cliente removido"}</p>
                        <p className="text-sm text-stone-500">{svc?.name ?? "Serviço"} · com {professional?.name ?? "—"} · {formatCurrency(a.priceCents)}</p>
                        {a.notes && <p className="mt-1 text-sm text-stone-500 italic">“{a.notes}”</p>}
                      </div>
                      <Badge tone={st.tone}>{st.label}</Badge>
                    </div>
                    {(manage || a.professionalId === user?.id) && (
                      <div className="mt-3 flex flex-wrap gap-1.5 border-t border-stone-100 pt-3">
                        {a.status === "scheduled" && <Button size="sm" variant="secondary" onClick={() => setStatus(a, "confirmed")}><Check className="h-4 w-4" /> Confirmar</Button>}
                        {!done && <Button size="sm" onClick={() => setStatus(a, "completed")}><CheckCheck className="h-4 w-4" /> Concluir</Button>}
                        {!done && <Button size="sm" variant="ghost" onClick={() => setStatus(a, "no_show")}><UserX className="h-4 w-4" /> Não veio</Button>}
                        {!done && <Button size="sm" variant="ghost" onClick={() => setStatus(a, "cancelled")}><Ban className="h-4 w-4" /> Cancelar</Button>}
                        {done && <Button size="sm" variant="ghost" onClick={() => setStatus(a, a.status === "completed" ? "confirmed" : "scheduled")}><Undo2 className="h-4 w-4" /> Desfazer</Button>}
                        {!done && client?.phone && (
                          <a href={`${whatsappLink(client.phone)}?text=${msg}`} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-emerald-700 hover:bg-emerald-50">
                            <MessageCircle className="h-4 w-4" /> Lembrar
                          </a>
                        )}
                        <div className="flex-1" />
                        {manage && <Button size="icon" variant="ghost" onClick={() => setForm({ open: true, appt: a })} aria-label="Editar"><Pencil className="h-4 w-4" /></Button>}
                        {manage && <Button size="icon" variant="ghost" onClick={() => remove(a)} aria-label="Apagar"><Trash2 className="h-4 w-4" /></Button>}
                      </div>
                    )}
                  </Card>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}

      <AppointmentForm open={form.open} appointment={form.appt} onClose={() => setForm({ open: false, appt: null })} onSaved={() => appts.reload(true)} defaultDate={selected} clients={clients} services={services} team={team} />
    </>
  );
}
