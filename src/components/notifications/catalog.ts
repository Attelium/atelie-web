import {
  AlertTriangle,
  Bell,
  CalendarCheck2,
  CalendarClock,
  CalendarPlus,
  CalendarX2,
  HandCoins,
  KeyRound,
  LogIn,
  Receipt,
  Scissors,
  Settings2,
  ShieldCheck,
  UserRound,
  UsersRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { AlertType, EventType, NotificationEvent, Tone } from "@/lib/api/notifications";

export const EVENT_INFO: Record<EventType, { label: string; description: string; icon: LucideIcon }> = {
  appointments_new: { label: "Novos agendamentos", description: "Quando alguém marca um horário na agenda.", icon: CalendarPlus },
  appointments_status: { label: "Confirmações e cancelamentos", description: "Confirmado, concluído, cancelado ou cliente que não veio.", icon: CalendarCheck2 },
  appointments_changed: { label: "Agendamentos alterados ou excluídos", description: "Mudança de horário, serviço, profissional ou exclusão.", icon: CalendarX2 },
  clients: { label: "Clientes", description: "Cliente novo, dados alterados ou excluído.", icon: UserRound },
  services: { label: "Serviços", description: "Serviço criado, preço alterado ou excluído.", icon: Scissors },
  finance: { label: "Financeiro", description: "Entradas, saídas, contas pagas, puladas e recorrências.", icon: Wallet },
  team: { label: "Equipe", description: "Pessoa adicionada, alterada ou removida.", icon: UsersRound },
  security: { label: "Segurança", description: "Tentativas de acesso negadas e senhas redefinidas.", icon: ShieldCheck },
  logins: { label: "Entradas no sistema", description: "Toda vez que alguém da equipe faz login.", icon: LogIn },
  system: { label: "Negócio e licença", description: "Dados do negócio, licença renovada ou alterada.", icon: Settings2 },
};

export const ALERT_INFO: Record<AlertType, { label: string; description: string; icon: LucideIcon }> = {
  bills_overdue: { label: "Contas vencidas", description: "Contas a pagar que passaram do vencimento.", icon: AlertTriangle },
  bills_due: { label: "Contas vencendo", description: "Contas a pagar perto do vencimento.", icon: Receipt },
  receivables_overdue: { label: "Valores a receber atrasados", description: "O que já deveria ter entrado e ainda está em aberto.", icon: HandCoins },
  appointments_upcoming: { label: "Próximos atendimentos", description: "Lembrete pouco antes de cada horário.", icon: CalendarClock },
  license: { label: "Licença do sistema", description: "Aviso quando a licença estiver perto de vencer.", icon: KeyRound },
};

export const TONE_STYLE: Record<Tone, string> = {
  info: "bg-sky-50 text-sky-600",
  brand: "bg-brand-50 text-brand-700",
  success: "bg-emerald-50 text-emerald-600",
  warning: "bg-amber-50 text-amber-600",
  danger: "bg-red-50 text-red-600",
};

export const SEVERITY_STYLE = {
  info: { box: "border-sky-100 bg-sky-50/60", icon: "bg-sky-100 text-sky-700", text: "text-sky-900" },
  warning: { box: "border-amber-200 bg-amber-50/70", icon: "bg-amber-100 text-amber-700", text: "text-amber-900" },
  danger: { box: "border-red-200 bg-red-50/70", icon: "bg-red-100 text-red-700", text: "text-red-900" },
} as const;

export const eventIcon = (e: Pick<NotificationEvent, "type">): LucideIcon => (e.type ? EVENT_INFO[e.type].icon : Bell);

/** "agora", "há 5 min", "há 2 h", "ontem 14:30", "12/12 09:10". */
export function timeAgo(iso: string, now = Date.now()) {
  const diff = Math.max(0, now - Date.parse(iso));
  const min = Math.floor(diff / 60_000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 12) return `há ${h} h`;
  const d = new Date(iso);
  const time = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const yesterday = new Date(now - 86_400_000);
  if (d.toDateString() === new Date(now).toDateString()) return `hoje ${time}`;
  if (d.toDateString() === yesterday.toDateString()) return `ontem ${time}`;
  return `${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })} ${time}`;
}
