"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { cn } from "@/lib/utils";

export interface BarSeries {
  label: string;
  /** Classe Tailwind da cor da barra (ex.: "bg-income"). */
  color: string;
}
export interface BarPoint {
  label: string;
  /** Texto da dica (título). */
  title?: string;
  values: number[];
}

/** Barras verticais (uma ou mais séries) com dica ao passar o mouse e tabela acessível. */
export function BarChart({ series, points, format, height = "h-56", maxLabels = 16 }: { series: BarSeries[]; points: BarPoint[]; format: (n: number) => string; height?: string; maxLabels?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...points.flatMap((p) => p.values));
  const every = Math.max(1, Math.ceil(points.length / maxLabels));
  return (
    <div>
      {series.length > 1 && (
        <div className="mb-3 flex flex-wrap items-center gap-4 text-sm text-stone-600">
          {series.map((s) => (
            <span key={s.label} className="flex items-center gap-1.5"><span className={cn("h-2.5 w-2.5 rounded-sm", s.color)} /> {s.label}</span>
          ))}
        </div>
      )}
      <div className={cn("relative flex items-end gap-[3px] border-b border-stone-200", height)}>
        {points.map((p, i) => (
          <div key={`${p.label}-${i}`} className="relative flex h-full min-w-0 flex-1 flex-col justify-end" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <div className={cn("absolute inset-x-0 top-0 bottom-0 rounded-md transition-colors", hover === i && "bg-stone-100/80")} />
            <div className="relative flex h-full items-end justify-center gap-[2px]">
              {p.values.map((v, j) => (
                <motion.div
                  key={j}
                  className={cn("w-full max-w-6 rounded-t", series[j]?.color)}
                  initial={{ height: 0 }}
                  animate={{ height: `${(v / max) * 100}%` }}
                  transition={{ delay: Math.min(i, 30) * 0.015, type: "spring", stiffness: 160, damping: 22 }}
                />
              ))}
            </div>
            <AnimatePresence>
              {hover === i && (
                <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={cn("pointer-events-none absolute bottom-full z-10 mb-2 w-44 rounded-xl border border-stone-200 bg-white p-2.5 text-xs shadow-lg", i > points.length / 2 ? "right-0" : "left-0")}>
                  <p className="mb-1 font-semibold text-stone-900 first-letter:uppercase">{p.title ?? p.label}</p>
                  {series.map((s, j) => (
                    <p key={s.label} className="flex justify-between gap-2 text-stone-600">
                      <span className="flex items-center gap-1"><span className={cn("h-2 w-2 rounded-sm", s.color)} />{s.label}</span>
                      <span className="font-medium text-stone-900">{format(p.values[j] ?? 0)}</span>
                    </p>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-[3px]">
        {points.map((p, i) => (
          <span key={`${p.label}-l${i}`} className="min-w-0 flex-1 truncate text-center text-[10px] text-stone-400">{i % every === 0 ? p.label : ""}</span>
        ))}
      </div>
      {/* Na div: uma tabela ignora a largura de 1px do sr-only e estoura a tela no celular. */}
      <div className="sr-only">
        <table>
          <thead><tr><th>Item</th>{series.map((s) => <th key={s.label}>{s.label}</th>)}</tr></thead>
          <tbody>{points.map((p, i) => <tr key={i}><td>{p.title ?? p.label}</td>{p.values.map((v, j) => <td key={j}>{format(v)}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}

/** Lista com barras horizontais proporcionais (rankings, categorias). */
export function HBars({ items, format, color = "bg-brand-500", empty = "Sem dados no período." }: { items: { label: string; value: number; hint?: string }[]; format: (n: number) => string; color?: string; empty?: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (!items.length) return <p className="py-6 text-center text-sm text-stone-400">{empty}</p>;
  return (
    <ul className="space-y-3">
      {items.map((it, i) => (
        <li key={`${it.label}-${i}`}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate text-stone-700">{it.label}</span>
            <span className="shrink-0 font-medium text-stone-900 tabular-nums">
              {format(it.value)}
              {it.hint && <span className="ml-1.5 text-xs font-normal text-stone-400">{it.hint}</span>}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-stone-100">
            <motion.div className={cn("h-full rounded-full", color)} initial={{ width: 0 }} animate={{ width: `${(it.value / max) * 100}%` }} transition={{ delay: i * 0.04, type: "spring", stiffness: 120, damping: 20 }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
