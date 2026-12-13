import { BarChart3, Bell, CalendarDays, HandCoins, History, LayoutDashboard, Receipt, Scissors, Users, UsersRound, Wallet, type LucideIcon } from "lucide-react";
import type { Permission } from "@/lib/permissions";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  permission: Permission | null;
  mobile?: boolean;
}

export const NAV: NavItem[] = [
  { href: "/painel", label: "Início", icon: LayoutDashboard, permission: null, mobile: true },
  { href: "/agenda", label: "Agenda", icon: CalendarDays, permission: "appointments.view", mobile: true },
  { href: "/clientes", label: "Clientes", icon: Users, permission: "clients.view", mobile: true },
  { href: "/servicos", label: "Serviços", icon: Scissors, permission: "services.view" },
  { href: "/financeiro", label: "Financeiro", icon: Wallet, permission: "finance.view", mobile: true },
  { href: "/contas-a-pagar", label: "Contas a pagar", icon: Receipt, permission: "finance.view" },
  { href: "/contas-a-receber", label: "Contas a receber", icon: HandCoins, permission: "finance.view" },
  { href: "/equipe", label: "Equipe", icon: UsersRound, permission: "team.view" },
  { href: "/relatorios", label: "Relatórios", icon: BarChart3, permission: "reports.view" },
  { href: "/logs", label: "Logs de alterações", icon: History, permission: "audit.view" },
  { href: "/notificacoes", label: "Notificações", icon: Bell, permission: null },
];
