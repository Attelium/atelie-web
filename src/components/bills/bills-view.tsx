"use client";

import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  CreditCard,
  HandCoins,
  Link2,
  MoreHorizontal,
  Pencil,
  Plus,
  Receipt,
  Repeat,
  Search,
  SkipForward,
  Trash2,
  Undo2,
  CalendarX2,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useAuth } from "../auth/auth-provider";
import { TransactionForm, type TransactionFormTarget } from "../finance/transaction-form";
import { Button } from "../ui/button";
import { useConfirm } from "../ui/confirm";
import { Input } from "../ui/field";
import { Badge, Card, CountUp, EmptyState, ErrorState, PageHeader, Segmented, listItem } from "../ui/misc";
import { SkeletonCards, SkeletonRows } from "../ui/skeleton";
import { useToast } from "../ui/toast";
import { PayModal, RuleModal } from "./bill-modals";
import { NewBillModal } from "./new-bill-modal";
import { billsApi, type Bill, type RecurringRule } from "@/lib/api/bills";
import { financeApi } from "@/lib/api/finance";
import { errorMessage } from "@/lib/api/http";
import type { Transaction, TransactionType } from "@/lib/api/types";
import { useResource } from "@/lib/hooks";
import { PAYMENT } from "@/lib/labels";
import { FREQUENCY_LABEL, ruleProgress } from "@/lib/recurrence";
import { cn, formatCurrency, formatDate, normalize, toDateInput } from "@/lib/utils";

type Filter = "open" | "overdue" | "paid" | "all";
type Tab = "bills" | "rules";

const COPY = {
  expense: {
    title: "Contas a pagar",
    description: "Tudo o que vence: contas do mês, salários, contas fixas e compras parceladas.",
    icon: Receipt,
    new: "Nova conta",
    pay: "Pagar",
    paid: "Paga",
    paidPlural: "Pagas",
    overdue: "Vencidas",
    open: "A pagar",
    empty: "Nenhuma conta neste mês",
    emptyHint: "Cadastre salários, aluguel, luz, internet ou compras parceladas para nunca mais esquecer um vencimento.",
    tone: "text-expense bg-orange-50",
  },
  income: {
    title: "Contas a receber",
    description: "O que ainda vai entrar: agendamentos confirmados, vendas a prazo e receitas recorrentes.",
    icon: HandCoins,
    new: "Novo valor a receber",
    pay: "Receber",
    paid: "Recebido",
    paidPlural: "Recebidos",
    overdue: "Atrasados",
    open: "A receber",
    empty: "Nada a receber neste mês",
    emptyHint: "Ao confirmar um agendamento na agenda, o valor aparece aqui automaticamente.",
    tone: "text-income bg-sky-50",
  },
} as const;

const DAY_MS = 86_400_000;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00`) - Date.parse(`${a}T12:00:00`)) / DAY_MS);
const monthName = (y: number, m: number) => {
  const s = new Date(y, m, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

function dueText(b: Bill, today: string, type: TransactionType) {
  if (b.status === "paid") return type === "income" ? "Recebido" : "Paga";
  if (b.status === "skipped") return "Pulada";
  const d = daysBetween(today, b.dueDate);
  if (d === 0) return "Vence hoje";
  if (d === 1) return "Vence amanhã";
  if (d > 1) return `Vence em ${d} dias`;
  return `Venceu há ${-d} ${d === -1 ? "dia" : "dias"}`;
}

function dayTitle(date: string, today: string) {
  const d = daysBetween(today, date);
  if (d === 0) return "Hoje";
  if (d === 1) return "Amanhã";
  return new Date(`${date}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
}

export function BillsView({ type }: { type: TransactionType }) {
  const copy = COPY[type];
  const { can } = useAuth();
  const manage = can("finance.manage");
  const toast = useToast();
  const confirm = useConfirm();

  const now = new Date();
  const [cursor, setCursor] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const period = useMemo(() => ({ from: new Date(cursor.y, cursor.m, 1).toISOString(), to: new Date(cursor.y, cursor.m + 1, 1).toISOString() }), [cursor]);
  const isCurrent = cursor.y === now.getFullYear() && cursor.m === now.getMonth();
  const shift = (delta: number) => setCursor((c) => ({ y: c.y + Math.floor((c.m + delta) / 12), m: (((c.m + delta) % 12) + 12) % 12 }));

  const [tab, setTab] = useState<Tab>("bills");
  const [filter, setFilter] = useState<Filter>("open");
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const [paying, setPaying] = useState<Bill | null>(null);
  const [editingRule, setEditingRule] = useState<RecurringRule | null>(null);
  const [txForm, setTxForm] = useState<TransactionFormTarget>(null);

  const bills = useResource(() => billsApi.list(type, period), [type, period.from]);
  const rules = useResource(() => billsApi.rules(), []);
  const refresh = () => {
    bills.reload(true);
    rules.reload(true);
  };

  const today = bills.data?.today ?? toDateInput(now);
  const all = bills.data?.data ?? [];
  const sum = (list: Bill[]) => list.reduce((s, b) => s + b.amountCents, 0);
  const overdue = all.filter((b) => b.status === "overdue");
  const open = all.filter((b) => b.status === "pending");
  const paid = all.filter((b) => b.status === "paid");
  const weekLimit = toDateInput(new Date(Date.parse(`${today}T12:00:00`) + 7 * DAY_MS));
  const dueWeek = open.filter((b) => b.dueDate <= weekLimit);

  const visible = all
    .filter((b) => (filter === "open" ? b.status === "pending" || b.status === "overdue" : filter === "overdue" ? b.status === "overdue" : filter === "paid" ? b.status === "paid" : true))
    .filter((b) => !search || normalize(`${b.description} ${b.category} ${b.clientName ?? ""}`).includes(normalize(search)));
  const overdueVisible = visible.filter((b) => b.status === "overdue");
  const byDay = new Map<string, Bill[]>();
  for (const b of visible.filter((x) => x.status !== "overdue")) byDay.set(b.dueDate, [...(byDay.get(b.dueDate) ?? []), b]);
  const groups = [...byDay.entries()];

  const myRules = (rules.data ?? []).filter((r) => r.type === type);
  const ruleById = new Map(myRules.map((r) => [r.id, r]));

  /* ---------- ações ---------- */

  async function skip(b: Bill) {
    if (!b.recurrenceId || !b.occurrenceDate) return;
    const ok = await confirm({ title: type === "expense" ? "Pular esta conta?" : "Pular este recebimento?", description: `“${b.description}” de ${formatDate(b.date, { day: "2-digit", month: "long" })} sai da lista sem virar lançamento. As próximas continuam normalmente.`, confirmLabel: "Pular" });
    if (!ok) return;
    try {
      await billsApi.skip(b.recurrenceId, b.occurrenceDate);
      toast({ kind: "success", title: "Pulada", description: "Você pode desfazer pelo filtro “Todas”." });
      refresh();
    } catch (e) {
      toast({ kind: "error", title: "Não foi possível pular", description: errorMessage(e) });
    }
  }

  /** Desfazer pulo/pagamento de ocorrência recorrente = apagar o lançamento (ela volta a ser prevista). */
  async function undo(b: Bill) {
    if (!b.transactionId) return;
    const wasPaid = b.status === "paid";
    const ok = await confirm({
      title: wasPaid ? (type === "expense" ? "Desfazer pagamento?" : "Desfazer recebimento?") : "Desfazer o pulo?",
      description: wasPaid ? `O lançamento de ${formatCurrency(b.amountCents)} sai do financeiro e a conta volta a ficar em aberto.` : "A conta volta para a lista em aberto.",
      confirmLabel: "Desfazer",
      danger: wasPaid,
    });
    if (!ok) return;
    try {
      if (b.recurrenceId) await financeApi.remove(b.transactionId);
      else await financeApi.update(b.transactionId, { ...toTransactionInput(b), paid: false });
      toast({ kind: "success", title: "Desfeito" });
      refresh();
    } catch (e) {
      toast({ kind: "error", title: "Não foi possível desfazer", description: errorMessage(e) });
    }
  }

  async function removeTx(b: Bill) {
    if (!b.transactionId) return;
    if (!(await confirm({ title: "Excluir esta conta?", description: `“${b.description}” de ${formatCurrency(b.amountCents)} será apagada.`, confirmLabel: "Excluir", danger: true }))) return;
    try {
      await financeApi.remove(b.transactionId);
      toast({ kind: "success", title: "Excluída" });
      refresh();
    } catch (e) {
      toast({ kind: "error", title: "Não foi possível excluir", description: errorMessage(e) });
    }
  }

  async function endRule(r: RecurringRule) {
    const ok = await confirm({
      title: r.installments ? "Encerrar o parcelamento?" : "Encerrar a conta recorrente?",
      description: `“${r.description}” não gera mais vencimentos a partir de hoje. O que já foi pago continua no histórico.`,
      confirmLabel: "Encerrar",
      danger: true,
    });
    if (!ok) return;
    try {
      await billsApi.endRule(r.id);
      toast({ kind: "success", title: "Encerrada" });
      refresh();
    } catch (e) {
      toast({ kind: "error", title: "Não foi possível encerrar", description: errorMessage(e) });
    }
  }

  const editBill = (b: Bill) => {
    if (b.transactionId) setTxForm({ mode: "edit", transaction: { id: b.transactionId, ...toTransactionInput(b) } });
    else if (b.recurrenceId && ruleById.get(b.recurrenceId)) setEditingRule(ruleById.get(b.recurrenceId)!);
  };

  /* ---------- tela ---------- */

  const cards: { label: string; value: number; hint: string; icon: LucideIcon; tone: string; onClick?: () => void }[] = [
    { label: copy.overdue, value: sum(overdue), hint: overdue.length ? `${overdue.length} em atraso` : "Nada em atraso", icon: AlertTriangle, tone: overdue.length ? "bg-red-50 text-red-600" : "bg-stone-100 text-stone-500", onClick: () => setFilter("overdue") },
    { label: `${copy.open} no mês`, value: sum(open), hint: `${open.length} ${open.length === 1 ? "lançamento" : "lançamentos"}`, icon: CalendarClock, tone: "bg-amber-50 text-amber-600", onClick: () => setFilter("open") },
    { label: "Próximos 7 dias", value: sum(dueWeek), hint: dueWeek.length ? `${dueWeek.length} ${dueWeek.length === 1 ? "vence" : "vencem"}` : "Nada vence", icon: CalendarDays, tone: "bg-violet-50 text-violet-600", onClick: () => setFilter("open") },
    { label: `${copy.paidPlural} no mês`, value: sum(paid), hint: `${paid.length} ${paid.length === 1 ? "lançamento" : "lançamentos"}`, icon: CheckCircle2, tone: "bg-emerald-50 text-emerald-600", onClick: () => setFilter("paid") },
  ];

  return (
    <>
      <PageHeader
        icon={<copy.icon className="h-6 w-6" />}
        title={copy.title}
        description={copy.description}
        actions={manage && <Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> {copy.new}</Button>}
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-2xl border border-stone-200/70 bg-white p-1 shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
          <Button size="icon" variant="ghost" onClick={() => shift(-1)} aria-label="Mês anterior"><ChevronLeft className="h-4 w-4" /></Button>
          <span className="min-w-40 text-center font-semibold text-stone-900">{monthName(cursor.y, cursor.m)}</span>
          <Button size="icon" variant="ghost" onClick={() => shift(1)} aria-label="Próximo mês"><ChevronRight className="h-4 w-4" /></Button>
          {!isCurrent && <Button size="sm" variant="ghost" onClick={() => setCursor({ y: now.getFullYear(), m: now.getMonth() })}>Hoje</Button>}
        </div>
        <Segmented id={`bills-tab-${type}`} value={tab} onChange={setTab} options={[{ value: "bills", label: "Vencimentos", icon: <CalendarDays /> }, { value: "rules", label: `Recorrentes e parceladas${myRules.length ? ` (${myRules.length})` : ""}`, icon: <Repeat /> }]} />
      </div>

      {tab === "bills" ? (
        <>
          {bills.loading ? (
            <SkeletonCards />
          ) : bills.error ? null : (
            <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
              {cards.map((c, i) => (
                <motion.button key={c.label} type="button" onClick={c.onClick} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="text-left">
                  <Card className="h-full p-4 transition hover:border-brand-200 sm:p-5">
                    <div className={cn("flex h-10 w-10 items-center justify-center rounded-xl", c.tone)}><c.icon className="h-5 w-5" /></div>
                    <p className="mt-4 text-sm text-stone-500">{c.label}</p>
                    <p className="mt-0.5 font-display text-lg font-semibold whitespace-nowrap text-stone-900 sm:text-2xl"><CountUp value={c.value} format={(n) => formatCurrency(Math.round(n))} /></p>
                    <p className="text-xs text-stone-400">{c.hint}</p>
                  </Card>
                </motion.button>
              ))}
            </div>
          )}

          <Card className="mt-5">
            <div className="flex flex-col gap-3 border-b border-stone-100 p-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="scrollbar-thin overflow-x-auto">
                <Segmented
                  id={`bills-filter-${type}`}
                  value={filter}
                  onChange={setFilter}
                  options={[
                    { value: "open", label: `Em aberto (${overdue.length + open.length})` },
                    { value: "overdue", label: `${copy.overdue} (${overdue.length})` },
                    { value: "paid", label: `${copy.paidPlural} (${paid.length})` },
                    { value: "all", label: "Todas" },
                  ]}
                />
              </div>
              <div className="lg:w-72"><Input aria-label="Buscar" placeholder="Buscar…" icon={<Search />} value={search} onChange={(e) => setSearch(e.target.value)} /></div>
            </div>

            {bills.loading ? (
              <SkeletonRows rows={6} />
            ) : bills.error ? (
              <ErrorState message={bills.error} onRetry={() => bills.reload()} />
            ) : !visible.length ? (
              <EmptyState
                icon={<copy.icon />}
                title={all.length ? "Nada com esse filtro" : copy.empty}
                description={all.length ? (filter === "open" ? "Tudo em dia por aqui. 🎉" : "Tente outro filtro.") : copy.emptyHint}
                action={!all.length && manage ? <Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> {copy.new}</Button> : undefined}
              />
            ) : (
              <div className="pb-2">
                {overdueVisible.length > 0 && (
                  <Group title={`${copy.overdue} · ${formatCurrency(sum(overdueVisible))}`} danger>
                    {overdueVisible.map((b, i) => <Row key={b.key} i={i} b={b} today={today} type={type} manage={manage} onPay={setPaying} onEdit={editBill} onSkip={skip} onUndo={undo} onRemove={removeTx} />)}
                  </Group>
                )}
                {groups.map(([date, list]) => (
                  <Group key={date} title={dayTitle(date, today)} subtitle={list.length > 1 ? formatCurrency(sum(list)) : undefined}>
                    {list.map((b, i) => <Row key={b.key} i={i} b={b} today={today} type={type} manage={manage} onPay={setPaying} onEdit={editBill} onSkip={skip} onUndo={undo} onRemove={removeTx} />)}
                  </Group>
                ))}
              </div>
            )}
          </Card>
        </>
      ) : (
        <RulesList rules={myRules} loading={rules.loading} error={rules.error} onRetry={() => rules.reload()} today={today} type={type} manage={manage} onEdit={setEditingRule} onEnd={endRule} onCreate={() => setCreating(true)} />
      )}

      <NewBillModal type={type} open={creating} onClose={() => setCreating(false)} onSaved={refresh} />
      <PayModal bill={paying} onClose={() => setPaying(null)} onPaid={refresh} />
      <RuleModal rule={editingRule} today={today} onClose={() => setEditingRule(null)} onSaved={refresh} />
      <TransactionForm target={txForm} onClose={() => setTxForm(null)} onSaved={refresh} />
    </>
  );
}

const toTransactionInput = (b: Bill): Omit<Transaction, "id"> => ({
  type: b.type,
  description: b.description,
  category: b.category,
  amountCents: b.amountCents,
  date: b.date,
  paymentMethod: b.paymentMethod,
  paid: b.status === "paid",
  appointmentId: b.appointmentId,
  recurrenceId: b.recurrenceId,
  occurrenceDate: b.occurrenceDate,
});

function Group({ title, subtitle, danger, children }: { title: string; subtitle?: string; danger?: boolean; children: React.ReactNode }) {
  return (
    <section>
      <div className={cn("flex items-center justify-between px-4 pt-4 pb-1.5 text-xs font-semibold tracking-wide uppercase sm:px-5", danger ? "text-red-600" : "text-stone-500")}>
        <span className="flex items-center gap-1.5">{danger && <AlertTriangle className="h-3.5 w-3.5" />}{title}</span>
        {subtitle && <span className="font-medium normal-case">{subtitle}</span>}
      </div>
      <ul className={cn("mx-2 divide-y divide-stone-100 overflow-hidden rounded-2xl sm:mx-3", danger && "bg-red-50/40 ring-1 ring-red-100")}>
        <AnimatePresence initial>{children}</AnimatePresence>
      </ul>
    </section>
  );
}

function Row({ b, i, today, type, manage, onPay, onEdit, onSkip, onUndo, onRemove }: {
  b: Bill;
  i: number;
  today: string;
  type: TransactionType;
  manage: boolean;
  onPay: (b: Bill) => void;
  onEdit: (b: Bill) => void;
  onSkip: (b: Bill) => void;
  onUndo: (b: Bill) => void;
  onRemove: (b: Bill) => void;
}) {
  const copy = COPY[type];
  const isOpen = b.status === "pending" || b.status === "overdue";
  const Icon = b.appointmentId ? CalendarDays : b.installments ? CreditCard : b.recurrenceId ? Repeat : type === "expense" ? Receipt : CircleDollarSign;
  const statusTone = b.status === "paid" ? "green" : b.status === "overdue" ? "red" : b.status === "skipped" ? "neutral" : daysBetween(today, b.dueDate) <= 3 ? "amber" : "blue";

  const actions: { label: string; icon: LucideIcon; run: () => void; danger?: boolean }[] = [];
  if (manage) {
    if (b.transactionId || b.recurrenceId) actions.push({ label: b.transactionId ? "Editar" : "Editar recorrência", icon: Pencil, run: () => onEdit(b) });
    if (isOpen && b.source === "forecast") actions.push({ label: "Pular esta vez", icon: SkipForward, run: () => onSkip(b) });
    if (b.status === "skipped" || (b.status === "paid" && b.transactionId)) actions.push({ label: b.status === "skipped" ? "Desfazer pulo" : type === "expense" ? "Desfazer pagamento" : "Desfazer recebimento", icon: Undo2, run: () => onUndo(b) });
    if (b.transactionId && !b.recurrenceId && !b.appointmentId) actions.push({ label: "Excluir", icon: Trash2, run: () => onRemove(b), danger: true });
  }

  return (
    <motion.li custom={i} variants={listItem} initial="hidden" animate="show" exit={{ opacity: 0 }} className={cn("flex items-center gap-3 bg-white/60 px-3 py-3 sm:px-4", b.status === "skipped" && "opacity-60")}>
      <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", b.status === "paid" ? "bg-emerald-50 text-emerald-600" : b.status === "overdue" ? "bg-red-100 text-red-600" : copy.tone)}>
        <Icon className="h-5 w-5" />
      </div>
      <div className="min-w-0 flex-1">
        <p className={cn("flex flex-wrap items-center gap-x-2 gap-y-0.5 font-medium text-stone-900", b.status === "skipped" && "line-through")}>
          <span className="truncate">{b.description}</span>
          {b.installment && b.installments ? <Badge tone="brand">{b.installment}/{b.installments}</Badge> : b.frequency ? <Badge tone="neutral"><Repeat className="h-3 w-3" /> {FREQUENCY_LABEL[b.frequency]}</Badge> : null}
          {b.appointmentId && <Badge tone="blue"><Link2 className="h-3 w-3" /> Agenda</Badge>}
        </p>
        <p className="truncate text-sm text-stone-500">
          {[b.clientName, b.category, PAYMENT[b.paymentMethod], formatDate(b.date, { day: "2-digit", month: "short" })].filter(Boolean).join(" · ")}
        </p>
      </div>
      <div className="hidden text-right sm:block">
        <p className="font-semibold text-stone-900 tabular-nums">{b.estimated && <span className="text-stone-400" title="Valor estimado">~ </span>}{formatCurrency(b.amountCents)}</p>
        <Badge tone={statusTone}>{dueText(b, today, type)}</Badge>
      </div>
      <div className="flex flex-col items-end gap-1 sm:hidden">
        <p className="text-sm font-semibold text-stone-900 tabular-nums">{b.estimated && "~ "}{formatCurrency(b.amountCents)}</p>
        <Badge tone={statusTone}>{dueText(b, today, type)}</Badge>
      </div>
      {manage && isOpen && (
        <Button size="sm" variant={b.status === "overdue" ? "primary" : "secondary"} onClick={() => onPay(b)} className="shrink-0">
          <Check className="h-4 w-4" /> <span className="hidden sm:inline">{copy.pay}</span>
        </Button>
      )}
      {actions.length > 0 && <ActionsMenu actions={actions} />}
    </motion.li>
  );
}

function ActionsMenu({ actions }: { actions: { label: string; icon: LucideIcon; run: () => void; danger?: boolean }[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <button onClick={() => setOpen((o) => !o)} className="rounded-lg p-2 text-stone-400 hover:bg-stone-100 hover:text-stone-700" aria-label="Mais ações">
        <MoreHorizontal className="h-4.5 w-4.5" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, scale: 0.95, y: -4 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }} transition={{ duration: 0.12 }} className="absolute right-0 z-10 mt-1 w-52 origin-top-right rounded-xl border border-stone-200 bg-white p-1 shadow-lg">
            {actions.map((a) => (
              <button key={a.label} onClick={() => { setOpen(false); a.run(); }} className={cn("flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm", a.danger ? "text-red-600 hover:bg-red-50" : "text-stone-700 hover:bg-stone-50")}>
                <a.icon className="h-4 w-4" /> {a.label}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function RulesList({ rules, loading, error, onRetry, today, type, manage, onEdit, onEnd, onCreate }: {
  rules: RecurringRule[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  today: string;
  type: TransactionType;
  manage: boolean;
  onEdit: (r: RecurringRule) => void;
  onEnd: (r: RecurringRule) => void;
  onCreate: () => void;
}) {
  if (loading) return <Card><SkeletonRows rows={4} /></Card>;
  if (error) return <Card><ErrorState message={error} onRetry={onRetry} /></Card>;
  if (!rules.length)
    return (
      <Card>
        <EmptyState
          icon={<Repeat />}
          title={type === "expense" ? "Nenhuma conta recorrente ou parcelada" : "Nenhuma receita recorrente"}
          description={type === "expense" ? "Cadastre uma vez e o sistema lembra todo mês: salários, aluguel, luz, internet, compras parceladas…" : "Cadastre valores que entram todo mês, como aluguel de cadeira ou pacotes."}
          action={manage ? <Button onClick={onCreate}><Plus className="h-4 w-4" /> Cadastrar</Button> : undefined}
        />
      </Card>
    );

  const withProgress = rules.map((r) => ({ r, p: ruleProgress(r, today) }));
  const active = withProgress.filter((x) => !x.p.finished);
  const ended = withProgress.filter((x) => x.p.finished);
  const monthly = active.filter((x) => x.r.frequency === "monthly").reduce((s, x) => s + x.r.amountCents, 0);

  return (
    <div className="space-y-5">
      <Card className="flex flex-wrap items-center gap-x-8 gap-y-2 p-4 text-sm text-stone-600 sm:p-5">
        <span><strong className="font-display text-xl text-stone-900">{formatCurrency(monthly)}</strong> {type === "expense" ? "em contas fixas" : "em receitas fixas"} por mês</span>
        <span>{active.length} {active.length === 1 ? "ativa" : "ativas"}{ended.length ? ` · ${ended.length} encerrada${ended.length === 1 ? "" : "s"}` : ""}</span>
      </Card>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {[...active, ...ended].map(({ r, p }, i) => (
          <motion.div key={r.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 10) * 0.04 }}>
            <Card className={cn("flex h-full flex-col p-5", p.finished && "opacity-60")}>
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600">{r.installments ? <CreditCard className="h-5 w-5" /> : <Repeat className="h-5 w-5" />}</div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-stone-900">{r.description}</p>
                  <p className="text-sm text-stone-500">{r.category || "Sem categoria"} · {PAYMENT[r.paymentMethod]}</p>
                </div>
                {p.finished ? <Badge tone="neutral">Encerrada</Badge> : r.installments ? <Badge tone="brand">Parcelada</Badge> : <Badge tone="neutral">{FREQUENCY_LABEL[r.frequency]}</Badge>}
              </div>
              <p className="mt-4 font-display text-2xl font-semibold text-stone-900">
                {r.amountKind === "variable" && <span className="text-base text-stone-400">~ </span>}
                {formatCurrency(r.amountCents)}
                <span className="text-sm font-normal text-stone-500"> {r.installments ? `x ${r.installments}` : r.frequency === "monthly" ? "/ mês" : "/ ano"}</span>
              </p>
              {r.amountKind === "variable" && <p className="text-xs text-stone-400">Valor varia — estimativa pela média dos últimos pagamentos</p>}
              {r.installments ? (
                <div className="mt-3">
                  <div className="mb-1 flex justify-between text-xs text-stone-500"><span>{p.elapsed} de {r.installments} parcelas já venceram</span><span>total {formatCurrency(r.amountCents * r.installments)}</span></div>
                  <div className="h-2 overflow-hidden rounded-full bg-stone-100"><motion.div className="h-full rounded-full bg-violet-500" initial={{ width: 0 }} animate={{ width: `${(p.elapsed / r.installments) * 100}%` }} /></div>
                </div>
              ) : null}
              <div className="mt-3 space-y-0.5 text-sm text-stone-500">
                {p.next && <p>Próximo vencimento: <strong className="font-medium text-stone-800">{formatDate(`${p.next}T12:00:00`, { day: "2-digit", month: "short", year: "numeric" })}</strong></p>}
                {p.lastDate && <p>{p.finished ? "Terminou em" : "Termina em"} {formatDate(`${p.lastDate}T12:00:00`, { day: "2-digit", month: "short", year: "numeric" })}</p>}
                {!p.lastDate && !p.finished && <p>Sem data para acabar</p>}
              </div>
              {manage && !p.finished && (
                <div className="mt-auto flex gap-2 border-t border-stone-100 pt-3">
                  <Button size="sm" variant="ghost" onClick={() => onEdit(r)}><Pencil className="h-4 w-4" /> Editar</Button>
                  <Button size="sm" variant="ghost" onClick={() => onEnd(r)} className="text-red-600"><CalendarX2 className="h-4 w-4" /> Encerrar</Button>
                </div>
              )}
            </Card>
          </motion.div>
        ))}
      </div>
      <p className="text-center text-sm text-stone-500">Os vencimentos de cada mês aparecem na aba <strong>Vencimentos</strong>. Para ver tudo o que já foi pago, abra o <Link href="/financeiro" className="font-medium text-brand-700 hover:underline">Financeiro</Link>.</p>
    </div>
  );
}
