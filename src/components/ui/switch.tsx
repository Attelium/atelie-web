"use client";

import { motion } from "motion/react";
import { cn } from "@/lib/utils";

/** Interruptor liga/desliga acessível (role="switch"). */
export function Switch({ checked, onChange, disabled, label }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn("relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors disabled:opacity-50", checked ? "bg-brand-600" : "bg-stone-300")}
    >
      <motion.span layout transition={{ type: "spring", stiffness: 600, damping: 35 }} className={cn("h-5 w-5 rounded-full bg-white shadow-sm", checked && "ml-auto")} />
    </button>
  );
}
