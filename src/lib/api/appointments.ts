import { http } from "./http";
import { pick } from "./mode";
import { latency, read, update } from "./mock/db";
import type { TenantData } from "./mock/db";
import type { Appointment, AppointmentInput, AppointmentStatus } from "./types";
import { uid } from "../utils";

export interface AppointmentFilter {
  from: string;
  to: string;
  professionalId?: string;
}

const qs = (f: AppointmentFilter) => new URLSearchParams(Object.entries(f).filter(([, v]) => v) as [string, string][]).toString();

const enc = encodeURIComponent;

const real = {
  list: (f: AppointmentFilter) => http<{ data: Appointment[] }>(`/api/appointments?${qs(f)}`).then((r) => r.data),
  create: (i: AppointmentInput) => http<Appointment>("/api/appointments", { method: "POST", body: i }),
  update: (id: string, i: AppointmentInput) => http<Appointment>(`/api/appointments/${enc(id)}`, { method: "PUT", body: i }),
  setStatus: (id: string, status: AppointmentStatus) =>
    http<Appointment>(`/api/appointments/${enc(id)}/status`, { method: "PATCH", body: { status } }),
  remove: (id: string) => http<void>(`/api/appointments/${enc(id)}`, { method: "DELETE" }),
};

function withEnd(i: AppointmentInput): Omit<Appointment, "id"> {
  if (i.endsAt) return i as Omit<Appointment, "id">;
  const svc = read().services.find((s) => s.id === i.serviceId);
  const end = new Date(new Date(i.startsAt).getTime() + (svc?.durationMinutes ?? 60) * 60000);
  return { ...i, endsAt: end.toISOString() };
}

/** O horário já está ocupado por outro atendimento do mesmo profissional? */
function assertFree(d: TenantData, a: Appointment) {
  const free = (s: AppointmentStatus) => s === "cancelled" || s === "no_show";
  const busy = !free(a.status) && d.appointments.some((x) => x.id !== a.id && !free(x.status) && x.professionalId === a.professionalId && x.startsAt < a.endsAt && x.endsAt > a.startsAt);
  if (busy) throw new Error("Este profissional já tem um atendimento nesse horário.");
}

const mock: typeof real = {
  async list(f) {
    await latency();
    return read()
      .appointments.filter((a) => a.startsAt >= f.from && a.startsAt < f.to && (!f.professionalId || a.professionalId === f.professionalId))
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  },
  async create(i) {
    await latency();
    const a = { ...withEnd(i), id: uid() };
    update((d) => {
      assertFree(d, a);
      d.appointments.push(a);
    });
    return a;
  },
  async update(id, i) {
    await latency();
    return update((d) => {
      const idx = d.appointments.findIndex((a) => a.id === id);
      const next = { ...withEnd({ ...i, endsAt: undefined }), id };
      assertFree(d, next);
      d.appointments[idx] = next;
      return d.appointments[idx];
    });
  },
  async setStatus(id, status) {
    await latency(250, 500);
    return update((d) => {
      const a = d.appointments.find((x) => x.id === id)!;
      const previous = a.status;
      if (previous === "cancelled" || previous === "no_show") assertFree(d, { ...a, status });
      a.status = status;
      // Mesma regra da API: confirmado → a receber, concluído → recebido, demais → sai do a receber.
      const current = d.transactions.find((t) => t.appointmentId === id && t.type === "income");
      // O que já foi recebido só muda quando a conclusão é desfeita.
      if (current?.paid && !(previous === "completed" && status !== "completed")) return a;
      if (status === "confirmed" || status === "completed") {
        const svc = d.services.find((s) => s.id === a.serviceId);
        const values = { description: svc?.name ?? "Atendimento", amountCents: a.priceCents, date: a.startsAt, paid: status === "completed" };
        if (current) Object.assign(current, values);
        else d.transactions.push({ id: uid(), type: "income", category: "Atendimentos", paymentMethod: "pix", appointmentId: id, ...values });
      } else if (current) {
        d.transactions = d.transactions.filter((t) => t !== current);
      }
      return a;
    });
  },
  async remove(id) {
    await latency();
    update((d) => {
      d.appointments = d.appointments.filter((a) => a.id !== id);
    });
  },
};

export const appointmentsApi = pick(real, mock);
