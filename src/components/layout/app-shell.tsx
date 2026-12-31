"use client";

import { AnimatePresence, motion } from "motion/react";
import {
  Building2,
  ChevronDown,
  FlaskConical,
  LogOut,
  Menu,
  Sparkles,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "../auth/auth-provider";
import { Avatar, Badge } from "../ui/misc";
import { FullScreenLoader, Logo } from "../ui/loader";
import { NAV } from "./nav";
import { LicenseBanner, LicenseBlocked } from "./license-notice";
import { NotificationBell } from "../notifications/notification-bell";
import { NotificationProvider } from "../notifications/notification-provider";
import { ROLE_LABEL } from "@/lib/permissions";
import { checkHealth } from "@/lib/api/health";
import { cn } from "@/lib/utils";
import { useOnChange } from "@/lib/hooks";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, ready, license } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [drawer, setDrawer] = useState(false);

  useEffect(() => {
    if (ready && !user) router.replace("/entrar");
  }, [ready, user, router]);

  useOnChange(pathname, () => setDrawer(false));

  if (!ready || !user)
    return <FullScreenLoader label="Preparando seu ateliê…" />;

  return (
    <NotificationProvider enabled={!license || license.usable}>
      <div className="min-h-dvh lg:pl-64">
        {/* Sidebar desktop */}
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-stone-200/70 bg-white/80 backdrop-blur lg:flex">
          <SidebarContent />
        </aside>

        {/* Gaveta mobile */}
        <AnimatePresence>
          {drawer && (
            <>
              <motion.div
                className="fixed inset-0 z-40 bg-stone-900/30 lg:hidden"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setDrawer(false)}
              />
              <motion.aside
                className="fixed inset-y-0 left-0 z-50 flex w-72 flex-col bg-white shadow-2xl lg:hidden"
                initial={{ x: "-100%" }}
                animate={{ x: 0 }}
                exit={{ x: "-100%" }}
                transition={{ type: "spring", stiffness: 380, damping: 36 }}
              >
                <button
                  onClick={() => setDrawer(false)}
                  className="absolute top-5 right-4 rounded-lg p-1.5 text-stone-400 hover:bg-stone-100"
                  aria-label="Fechar menu"
                >
                  <X className="h-5 w-5" />
                </button>
                <SidebarContent />
              </motion.aside>
            </>
          )}
        </AnimatePresence>

        <Topbar onMenu={() => setDrawer(true)} />

        <main className="mx-auto max-w-7xl px-4 pt-6 pb-28 sm:px-6 lg:px-10 lg:pb-12">
          {license && !license.usable ? (
            <LicenseBlocked license={license} />
          ) : (
            <motion.div
              key={pathname}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            >
              {license && <LicenseBanner license={license} />}
              {children}
            </motion.div>
          )}
        </main>

        <BottomNav />
      </div>
    </NotificationProvider>
  );
}

function SidebarContent() {
  const pathname = usePathname();
  const { can, businessName, user } = useAuth();
  const items = NAV.filter((n) => !n.permission || can(n.permission));
  return (
    <>
      <div className="px-6 pt-6 pb-4">
        <Logo />
      </div>
      <div className="mx-4 mb-4 flex items-center gap-3 rounded-2xl bg-brand-50/70 p-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-brand-700 shadow-sm">
          <Building2 className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-stone-900">
            {businessName}
          </p>
          <p className="text-xs text-stone-500">
            {user && ROLE_LABEL[user.role]}
          </p>
        </div>
      </div>
      <nav className="scrollbar-thin min-h-0 flex-1 space-y-1 overflow-y-auto px-3">
        {items.map((item) => {
          const active = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-medium transition-colors",
                active
                  ? "text-brand-800"
                  : "text-stone-600 hover:bg-stone-100/70 hover:text-stone-900",
              )}
            >
              {active && (
                <motion.span
                  layoutId="nav-active"
                  className="absolute inset-0 rounded-xl bg-brand-100/70"
                  transition={{ type: "spring", stiffness: 500, damping: 38 }}
                />
              )}
              <item.icon className="relative h-5 w-5" />
              <span className="relative flex-1">{item.label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="p-4 [@media(max-height:860px)]:hidden">
        <div className="rounded-2xl border border-dashed border-brand-200 bg-gradient-to-br from-brand-50 to-amber-50/60 p-4">
          <Sparkles className="h-5 w-5 text-brand-600" />
          <p className="mt-2 text-sm font-semibold text-stone-800">Dica</p>
          <p className="mt-0.5 text-xs leading-relaxed text-stone-600">
            Ao concluir um atendimento na agenda, o valor entra sozinho no
            financeiro.
          </p>
        </div>
      </div>
    </>
  );
}

function Topbar({ onMenu }: { onMenu: () => void }) {
  const { demo } = useAuth();
  const [online, setOnline] = useState<boolean | null>(null);
  useEffect(() => {
    checkHealth().then(setOnline);
  }, []);
  return (
    <header className="sticky top-0 z-20 border-b border-stone-200/60 bg-cream/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-4 sm:gap-3 sm:px-6 lg:px-10">
        <button
          onClick={onMenu}
          className="rounded-lg p-2 text-stone-600 hover:bg-stone-100 lg:hidden"
          aria-label="Abrir menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="lg:hidden">
          <Logo compact />
        </div>
        <div className="flex-1" />
        {demo ? (
          <Badge tone="amber" className="py-1">
            <FlaskConical className="h-3.5 w-3.5" />
            <span className="sm:hidden">Demo</span>
            <span className="hidden sm:inline">Modo demonstração</span>
          </Badge>
        ) : (
          online !== null && (
            <span
              className="hidden items-center gap-1.5 text-xs text-stone-500 sm:flex"
              title={online ? "Servidor respondendo" : "Servidor fora do ar"}
            >
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  online ? "bg-emerald-500" : "bg-red-500",
                )}
              >
                {online && (
                  <span className="block h-2 w-2 animate-ping rounded-full bg-emerald-400" />
                )}
              </span>
              {online ? "Conectado" : "Sem conexão com o servidor"}
            </span>
          )
        )}
        <NotificationBell />
        <UserMenu />
      </div>
    </header>
  );
}

function UserMenu() {
  const { user, logout, businessName } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) =>
      ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  if (!user) return null;
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-xl p-1 pr-2 hover:bg-stone-100"
      >
        <Avatar name={user.name} size="sm" />
        <span className="hidden text-sm font-medium text-stone-700 sm:block">
          {user.name.split(" ")[0]}
        </span>
        <ChevronDown
          className={cn(
            "h-4 w-4 text-stone-400 transition-transform",
            open && "rotate-180",
          )}
        />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 mt-2 w-64 origin-top-right overflow-hidden rounded-2xl border border-stone-200 bg-white p-1.5 shadow-xl shadow-stone-900/10"
          >
            <div className="px-3 py-2.5">
              <p className="font-semibold text-stone-900">{user.name}</p>
              <p className="text-sm text-stone-500">
                {ROLE_LABEL[user.role]} · {businessName}
              </p>
            </div>
            <div className="my-1 h-px bg-stone-100" />
            <button
              onClick={logout}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
            >
              <LogOut className="h-4 w-4" /> Sair
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function BottomNav() {
  const pathname = usePathname();
  const { can } = useAuth();
  const items = NAV.filter(
    (n) => n.mobile && (!n.permission || can(n.permission)),
  );
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white/90 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
      <div className="flex">
        {items.map((item) => {
          const active = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className="relative flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium"
            >
              {active && (
                <motion.span
                  layoutId="bottom-active"
                  className="absolute top-0 h-0.5 w-10 rounded-full bg-brand-600"
                />
              )}
              <item.icon
                className={cn(
                  "h-5 w-5",
                  active ? "text-brand-700" : "text-stone-400",
                )}
              />
              <span className={active ? "text-brand-800" : "text-stone-500"}>
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
