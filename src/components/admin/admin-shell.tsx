"use client";

import { motion } from "motion/react";
import { Activity, Building2, LayoutDashboard, LogOut, ShieldCheck, TrendingUp, UserCog } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { FullScreenLoader, Logo } from "../ui/loader";
import { Avatar, ErrorState } from "../ui/misc";
import { useAdmin } from "./admin-provider";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/admin", label: "Visão geral", icon: LayoutDashboard, exact: true },
  { href: "/admin/empresas", label: "Empresas e licenças", icon: Building2 },
  { href: "/admin/uso", label: "Uso do produto", icon: TrendingUp },
  { href: "/admin/saude", label: "Saúde da API", icon: Activity },
  { href: "/admin/administradores", label: "Administradores", icon: UserCog },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { admin, ready, error, retry, logout } = useAdmin();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (ready && !admin && !error) router.replace("/admin/entrar");
  }, [ready, admin, error, router]);

  if (ready && !admin && error)
    return (
      <div className="flex min-h-dvh items-center justify-center bg-stone-50 p-6">
        <ErrorState message={error} onRetry={retry} />
      </div>
    );

  if (!ready || !admin) return <FullScreenLoader label="Abrindo o painel admin…" />;

  const isActive = (n: (typeof NAV)[number]) => (n.exact ? pathname === n.href : pathname.startsWith(n.href));

  return (
    <div className="min-h-dvh bg-stone-50 lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-stone-950 text-stone-300 lg:flex">
        <div className="flex items-center gap-2 px-6 pt-6 pb-6">
          <div className="rounded-xl bg-white px-2.5 py-1.5"><Logo compact /></div>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-white"><ShieldCheck className="h-3.5 w-3.5" /> Admin</span>
        </div>
        <nav className="flex-1 space-y-1 px-3">
          {NAV.map((n) => {
            const active = isActive(n);
            return (
              <Link key={n.href} href={n.href} className={cn("relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium transition-colors", active ? "text-white" : "hover:bg-white/5 hover:text-white")}>
                {active && <motion.span layoutId="admin-nav" className="absolute inset-0 rounded-xl bg-white/10" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
                <n.icon className="relative h-5 w-5" />
                <span className="relative">{n.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="m-3 flex items-center gap-3 rounded-2xl bg-white/5 p-3">
          <Avatar name={admin.name} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{admin.name}</p>
            <p className="truncate text-xs text-stone-400">{admin.email}</p>
          </div>
          <button onClick={logout} className="rounded-lg p-2 text-stone-400 hover:bg-white/10 hover:text-white" title="Sair" aria-label="Sair">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </aside>

      {/* Topo mobile */}
      <header className="sticky top-0 z-20 bg-stone-950 text-white lg:hidden">
        <div className="flex h-14 items-center justify-between px-4">
          <span className="inline-flex items-center gap-1.5 font-semibold"><ShieldCheck className="h-4 w-4" /> Admin Ateliê</span>
          <button onClick={logout} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-stone-300 hover:bg-white/10"><LogOut className="h-4 w-4" /> Sair</button>
        </div>
        <nav className="scrollbar-thin flex gap-1 overflow-x-auto px-3 pb-2">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={cn("flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm", isActive(n) ? "bg-white/15 text-white" : "text-stone-400")}>
              <n.icon className="h-4 w-4" /> {n.label}
            </Link>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
        <motion.div key={pathname} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}>
          {children}
        </motion.div>
      </main>
    </div>
  );
}
