"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { formatCurrency } from "@/lib/utils";

interface Point {
  month: string; // AAAA-MM
  incomeCents: number;
  expenseCents: number;
}

const monthLabel = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");

/** Barras agrupadas Entradas × Saídas por mês, com dica ao passar o mouse e tabela acessível. */
export function CashflowChart({ data }: { data: Point[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.flatMap((d) => [d.incomeCents, d.expenseCents]));
  const nice = niceMax(max);
  const ticks = [0, 0.5, 1].map((t) => t * nice);

  return (
    <div>
      <div className="mb-4 flex items-center gap-4 text-sm text-stone-600">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-income" /> Entradas</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-expense" /> Saídas</span>
      </div>
      <div className="relative flex h-56 gap-2 pl-14">
        {/* grade */}
        {ticks.map((t) => (
          <div key={t} className="pointer-events-none absolute right-0 left-14 border-t border-stone-100" style={{ bottom: `${(t / nice) * 100}%` }}>
            <span className="absolute -top-2 -left-14 w-12 text-right text-[11px] text-stone-400">{compact(t)}</span>
          </div>
        ))}
        {data.map((d, i) => (
          <div key={d.month} className="relative flex flex-1 flex-col justify-end" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0}>
            <div className={`absolute inset-x-0 -top-2 bottom-0 rounded-xl transition-colors ${hover === i ? "bg-stone-100/70" : ""}`} />
            <div className="relative flex h-full items-end justify-center gap-[2px]">
              {(["incomeCents", "expenseCents"] as const).map((k, j) => (
                <motion.div
                  key={k}
                  className={`w-full max-w-7 rounded-t ${j === 0 ? "bg-income" : "bg-expense"}`}
                  initial={{ height: 0 }}
                  animate={{ height: `${(d[k] / nice) * 100}%` }}
                  transition={{ delay: i * 0.06 + j * 0.03, type: "spring", stiffness: 140, damping: 20 }}
                />
              ))}
            </div>
            <span className="absolute -bottom-6 left-0 right-0 text-center text-xs text-stone-500 capitalize">{monthLabel(d.month)}</span>
            <AnimatePresence>
              {hover === i && (
                <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute bottom-full left-1/2 z-10 mb-2 w-44 -translate-x-1/2 rounded-xl border border-stone-200 bg-white p-3 text-xs shadow-lg">
                  <p className="mb-1.5 font-semibold text-stone-900 capitalize">{new Date(`${d.month}-15T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</p>
                  <p className="flex justify-between text-stone-600"><span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-income" />Entradas</span><span className="font-medium text-stone-900">{formatCurrency(d.incomeCents)}</span></p>
                  <p className="mt-0.5 flex justify-between text-stone-600"><span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-expense" />Saídas</span><span className="font-medium text-stone-900">{formatCurrency(d.expenseCents)}</span></p>
                  <p className="mt-1.5 flex justify-between border-t border-stone-100 pt-1.5 text-stone-600"><span>Saldo</span><span className="font-semibold text-stone-900">{formatCurrency(d.incomeCents - d.expenseCents)}</span></p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ))}
      </div>
      <div className="h-6" />
      {/* Na div: uma tabela ignora a largura de 1px do sr-only e estoura a tela no celular. */}
      <div className="sr-only">
        <table>
          <caption>Entradas e saídas por mês</caption>
          <thead><tr><th>Mês</th><th>Entradas</th><th>Saídas</th></tr></thead>
          <tbody>{data.map((d) => <tr key={d.month}><td>{d.month}</td><td>{formatCurrency(d.incomeCents)}</td><td>{formatCurrency(d.expenseCents)}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}

function niceMax(cents: number) {
  const v = cents / 100;
  const pow = 10 ** Math.floor(Math.log10(v));
  const step = [1, 2, 2.5, 5, 10].find((s) => s * pow >= v) ?? 10;
  return step * pow * 100;
}

function compact(cents: number) {
  return new Intl.NumberFormat("pt-BR", { notation: "compact", style: "currency", currency: "BRL", maximumFractionDigits: 1 }).format(cents / 100);
}
