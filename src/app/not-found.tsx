import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/ui/loader";

export const metadata: Metadata = { title: "Página não encontrada" };

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-cream px-6 text-center">
      <Logo />
      <div>
        <h1 className="font-display text-3xl font-semibold text-stone-900">Página não encontrada</h1>
        <p className="mt-2 max-w-sm text-stone-500">O endereço pode ter mudado ou ter sido digitado errado.</p>
      </div>
      <Link href="/"><Button>Voltar para o início</Button></Link>
    </main>
  );
}
