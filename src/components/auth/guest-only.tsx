"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "./auth-provider";

/** Quem já está logado e abre /entrar vai direto para o painel. */
export function GuestOnly() {
  const { user, ready } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (ready && user) router.replace("/painel");
  }, [ready, user, router]);
  return null;
}
