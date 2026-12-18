"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { authApi } from "@/lib/api/auth";
import { LICENSE_EVENT, tokenStore, UNAUTHORIZED_EVENT } from "@/lib/api/http";
import { isDemo, setDemo } from "@/lib/api/mode";
import { setMockBusiness } from "@/lib/api/mock/db";
import type { Business, License, Session, User } from "@/lib/api/types";
import { can, type Permission } from "@/lib/permissions";

const USER_KEY = "atelie.user";
const BUSINESS_KEY = "atelie.business";

interface AuthState {
  user: User | null;
  businessName: string;
  /** Licença de uso; null no modo demonstração ou enquanto não carregou. */
  license: License | null;
  ready: boolean;
  demo: boolean;
  login: (email: string, password: string) => Promise<User>;
  enterDemo: () => Promise<User>;
  logout: () => void;
  setBusinessName: (name: string) => Promise<void>;
  /** Recarrega usuário, empresa e licença do servidor. */
  refreshSession: () => Promise<void>;
  can: (p: Permission) => boolean;
}

const Ctx = createContext<AuthState | null>(null);

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth fora do AuthProvider");
  return c;
}

/** Lê o "exp" do JWT (sem validar assinatura — quem valida é o backend). */
function isExpired(token: string) {
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return typeof payload.exp === "number" && payload.exp * 1000 < Date.now();
  } catch {
    return false;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [businessName, setBiz] = useState("");
  const [license, setLicense] = useState<License | null>(null);
  const [ready, setReady] = useState(false);
  const [demo, setDemoState] = useState(false);

  /** Guarda a sessão no navegador e libera o app. */
  const activate = useCallback((u: User, business: Business) => {
    localStorage.setItem(USER_KEY, JSON.stringify(u));
    localStorage.setItem(BUSINESS_KEY, JSON.stringify(business));
    setMockBusiness(u.businessId, { demo: isDemo(), owner: { id: u.id, name: u.name } });
    setBiz(business.name);
    setLicense(business.license ?? null);
    setDemoState(isDemo());
    setUser(u);
  }, []);

  const logout = useCallback(() => {
    tokenStore.clear();
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(BUSINESS_KEY);
    setDemo(false);
    setDemoState(false);
    setUser(null);
  }, []);

  useEffect(() => {
    const token = tokenStore.get();
    const rawUser = localStorage.getItem(USER_KEY);
    const rawBusiness = localStorage.getItem(BUSINESS_KEY);
    // Restaura a sessão salva (só existe no cliente, por isso no efeito) e confere no servidor em seguida.
    if (token && rawUser && !isExpired(token)) {
      try {
        const u: User = JSON.parse(rawUser);
        const business: Business = rawBusiness ? JSON.parse(rawBusiness) : { id: u.businessId, name: "Meu negócio" };
        // eslint-disable-next-line react-hooks/set-state-in-effect
        activate(u, business);
        // Perfil, nome ou empresa podem ter mudado; 401 dispara o logout pelo UNAUTHORIZED_EVENT.
        if (!isDemo())
          authApi.me().then(
            (s) => activate(s.user, s.business),
            () => undefined,
          );
      } catch {
        logout();
      }
    } else if (token) {
      logout();
    }
    setReady(true);
    const onUnauthorized = () => logout();
    // A API recusou por licença: mostra o bloqueio na hora, com os dados que vieram junto.
    const onLicense = (e: Event) => {
      const detail = (e as CustomEvent<License | undefined>).detail;
      if (detail) setLicense(detail);
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    window.addEventListener(LICENSE_EVENT, onLicense);
    return () => {
      window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
      window.removeEventListener(LICENSE_EVENT, onLicense);
    };
  }, [activate, logout]);

  const start = useCallback(
    (session: Session) => {
      tokenStore.set(session.token);
      activate(session.user, session.business);
      return session.user;
    },
    [activate],
  );

  const login = useCallback(async (email: string, password: string) => start(await authApi.login({ email, password })), [start]);

  const enterDemo = useCallback(async () => {
    setDemo(true);
    return login("demo@atelie.app", "demo");
  }, [login]);

  const setBusinessName = useCallback(
    async (name: string) => {
      if (!user) return;
      const business = await authApi.updateBusiness(name);
      activate(user, business);
    },
    [user, activate],
  );

  const refreshSession = useCallback(async () => {
    if (isDemo()) return;
    const s = await authApi.me();
    activate(s.user, s.business);
  }, [activate]);

  const value = useMemo<AuthState>(
    () => ({ user, businessName, license, ready, demo, login, enterDemo, logout, setBusinessName, refreshSession, can: (p) => can(user?.role, p) }),
    [user, businessName, license, ready, demo, login, enterDemo, logout, setBusinessName, refreshSession],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
