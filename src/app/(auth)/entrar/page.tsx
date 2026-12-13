"use client";

import { motion } from "motion/react";
import { ArrowRight, FlaskConical, Lock, Mail } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { errorMessage } from "@/lib/api/http";

export default function LoginPage() {
  const { login, enterDemo } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<"login" | "demo" | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading("login");
    try {
      await login(email.trim(), password);
      router.replace("/painel");
    } catch (err) {
      setError(errorMessage(err));
      setLoading(null);
    }
  }

  async function demo() {
    setLoading("demo");
    await enterDemo();
    router.replace("/painel");
  }

  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
      <h1 className="font-display text-3xl font-semibold text-stone-900">Que bom te ver!</h1>
      <p className="mt-2 text-stone-500">Entre com o e-mail e a senha cadastrados.</p>

      <form onSubmit={submit} className="mt-8 space-y-4">
        <Input label="E-mail" type="email" autoComplete="email" required icon={<Mail />} placeholder="voce@seunegocio.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Input label="Senha" type="password" autoComplete="current-password" required icon={<Lock />} placeholder="Sua senha" value={password} onChange={(e) => setPassword(e.target.value)} />

        {error && (
          <motion.p initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: [0, -6, 6, -3, 0] }} className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {error}
          </motion.p>
        )}

        <Button type="submit" size="lg" className="w-full" loading={loading === "login"} disabled={!!loading}>
          {loading === "login" ? "Entrando…" : "Entrar"}
          {loading !== "login" && <ArrowRight className="h-4 w-4" />}
        </Button>
      </form>

      <div className="my-6 flex items-center gap-3 text-xs text-stone-400">
        <div className="h-px flex-1 bg-stone-200" /> ou <div className="h-px flex-1 bg-stone-200" />
      </div>

      <Button variant="outline" size="lg" className="w-full" onClick={demo} loading={loading === "demo"} disabled={!!loading}>
        {loading !== "demo" && <FlaskConical className="h-4 w-4 text-brand-600" />}
        Explorar a demonstração
      </Button>

      <p className="mt-8 text-center text-sm text-stone-500">Ainda não tem acesso? Fale com o suporte do Ateliê.</p>
    </motion.div>
  );
}
