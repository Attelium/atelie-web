"use client";

import {
  Ban,
  Building2,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Activity,
  History,
  KeyRound,
  Plus,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useEffect, useState } from "react";
import { draftErrors, draftFrom, draftToInput, ExpiryText, LicenseFields, STATE, StateBadge, STATUS_LABEL, type LicenseDraft } from "@/components/admin/license-ui";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm";
import { Input } from "@/components/ui/field";
import { Badge, Card, EmptyState, ErrorState, PageHeader, Segmented } from "@/components/ui/misc";
import { Modal } from "@/components/ui/modal";
import { Skeleton, SkeletonRows } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { BarChart } from "@/components/charts/bar-chart";
import { adminApi, type AdminBusinessDetail, type AdminState, type LicenseSnapshot } from "@/lib/api/admin";
import { adminMetricsApi, type UsageBusiness } from "@/lib/api/admin-metrics";
import { errorMessage } from "@/lib/api/http";
import { useResource } from "@/lib/hooks";
import { ROLE_LABEL } from "@/lib/permissions";
import { addDays, cn, formatCurrency, formatDate, formatTime, shortDay, toDateInput } from "@/lib/utils";

const PAGE_SIZE = 20;
const STATES: AdminState[] = ["active", "trial", "expiring", "expired", "suspended", "cancelled"];
const urlParam = (k: string) => (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get(k));

export default function AdminBusinessesPage() {
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  // Links do painel: /admin/empresas?estado=expired ou ?id=<empresa>
  // (a página só monta no navegador, depois que a sessão admin é confirmada)
  const [state, setState] = useState<AdminState | "">(() => {
    const s = urlParam("estado");
    return s && (STATES as string[]).includes(s) ? (s as AdminState) : "";
  });
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(() => urlParam("id"));
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setQ(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const list = useResource(() => adminApi.businesses({ q, state, page, pageSize: PAGE_SIZE }), [q, state, page]);

  return (
    <>
      <PageHeader
        icon={<Building2 className="h-6 w-6" />}
        title="Empresas e licenças"
        description="Controle quem pode usar o sistema, até quando e em qual plano."
        actions={<Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> Nova empresa</Button>}
      />

      <Card className="mb-5 space-y-3 p-4">
        <Input aria-label="Buscar" icon={<Search />} placeholder="Buscar por empresa, responsável ou e-mail…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <div className="scrollbar-thin overflow-x-auto">
          <Segmented
            id="admin-state"
            value={state || "all"}
            onChange={(v) => {
              setState(v === "all" ? "" : (v as AdminState));
              setPage(1);
            }}
            options={[{ value: "all", label: "Todas" }, ...STATES.map((s) => ({ value: s, label: STATE[s].label }))]}
          />
        </div>
      </Card>

      {list.loading ? (
        <Card className="p-5"><SkeletonRows rows={6} /></Card>
      ) : list.error || !list.data ? (
        <Card><ErrorState message={list.error ?? "Erro"} onRetry={() => list.reload()} /></Card>
      ) : !list.data.data.length ? (
        <Card><EmptyState icon={<Building2 />} title="Nenhuma empresa encontrada" description={q || state ? "Tente outra busca ou filtro." : "Cadastre a primeira empresa pelo botão “Nova empresa”."} /></Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="scrollbar-thin overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead>
                <tr className="border-b border-stone-100 bg-stone-50/60 text-left text-xs tracking-wide text-stone-500 uppercase">
                  <th className="px-5 py-3 font-medium">Empresa</th>
                  <th className="px-3 py-3 font-medium">Situação</th>
                  <th className="px-3 py-3 font-medium">Plano</th>
                  <th className="px-3 py-3 font-medium">Vencimento</th>
                  <th className="px-3 py-3 text-right font-medium">Usuários</th>
                  <th className="px-3 py-3 text-right font-medium">Agend. 30d</th>
                  <th className="px-5 py-3 font-medium">Último uso</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {list.data.data.map((b) => (
                  <tr key={b.id} onClick={() => setOpenId(b.id)} className="cursor-pointer hover:bg-brand-50/30">
                    <td className="px-5 py-3">
                      <p className="font-medium text-stone-900">{b.name}</p>
                      <p className="text-xs text-stone-500">{b.owner ? `${b.owner.name} · ${b.owner.email}` : "Sem responsável"}</p>
                    </td>
                    <td className="px-3 py-3"><StateBadge state={b.state} /></td>
                    <td className="px-3 py-3 text-stone-700">
                      {b.license.plan}
                      {b.license.monthlyPriceCents > 0 && <p className="text-xs text-stone-500">{formatCurrency(b.license.monthlyPriceCents)}/mês</p>}
                    </td>
                    <td className="px-3 py-3 text-xs"><ExpiryText license={b.license} /></td>
                    <td className="px-3 py-3 text-right tabular-nums text-stone-700">{b.activeUsersCount}{b.license.maxUsers ? ` / ${b.license.maxUsers}` : ""}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-stone-700">{b.appointmentsLast30}</td>
                    <td className="px-5 py-3 text-xs text-stone-500">{b.lastActivityAt ? formatDate(b.lastActivityAt) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-stone-100 px-5 py-3 text-sm text-stone-500">
            <span>{list.data.total} {list.data.total === 1 ? "empresa" : "empresas"}</span>
            {list.data.totalPages > 1 && (
              <div className="flex items-center gap-2">
                <Button size="icon" variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Página anterior"><ChevronLeft className="h-4 w-4" /></Button>
                <span>{page} de {list.data.totalPages}</span>
                <Button size="icon" variant="ghost" disabled={page >= list.data.totalPages} onClick={() => setPage(page + 1)} aria-label="Próxima página"><ChevronRight className="h-4 w-4" /></Button>
              </div>
            )}
          </div>
        </Card>
      )}

      {openId && <BusinessModal id={openId} onClose={() => setOpenId(null)} onChanged={() => list.reload(true)} />}
      <CreateBusinessModal open={creating} onClose={() => setCreating(false)} onCreated={(id) => { setCreating(false); list.reload(true); setOpenId(id); }} />
    </>
  );
}

/* ---------- detalhe ---------- */

type Tab = "license" | "team" | "usage" | "history";

function BusinessModal({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const { data, loading, error, reload } = useResource(() => adminApi.business(id), [id]);
  const [tab, setTab] = useState<Tab>("license");
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState<string | null>(null);
  const [draft, setDraft] = useState<LicenseDraft | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [resetFor, setResetFor] = useState<{ id: string; name: string } | null>(null);

  const current = draft ?? draftFrom(data?.license);
  const errors = draftErrors(current);

  async function run(key: string, fn: () => Promise<unknown>, success: string) {
    setBusy(key);
    try {
      await fn();
      toast({ kind: "success", title: success });
      setDraft(null);
      setShowErrors(false);
      reload(true);
      onChanged();
    } catch (e) {
      toast({ kind: "error", title: "Não foi possível salvar", description: errorMessage(e) });
    } finally {
      setBusy(null);
    }
  }

  const extend = (days: number) => run(`extend-${days}`, () => adminApi.extendLicense(id, days), `Licença renovada por ${days === 365 ? "1 ano" : `${days} dias`}`);

  async function setStatus(status: "suspended" | "active" | "cancelled") {
    if (!data) return;
    if (status !== "active") {
      const ok = await confirm({
        title: status === "suspended" ? "Suspender a licença?" : "Cancelar a licença?",
        description: `Ninguém da empresa “${data.name}” vai conseguir usar o sistema até a licença ser reativada. Os dados continuam salvos.`,
        confirmLabel: status === "suspended" ? "Suspender" : "Cancelar licença",
        danger: true,
      });
      if (!ok) return;
    }
    await run(status, () => adminApi.updateLicense(id, { ...draftToInput(draftFrom(data.license)), status }), status === "active" ? "Licença reativada" : status === "suspended" ? "Licença suspensa" : "Licença cancelada");
  }

  async function save() {
    if (Object.keys(errors).length) {
      setShowErrors(true);
      return;
    }
    await run("save", () => adminApi.updateLicense(id, draftToInput(current)), "Licença atualizada");
  }

  return (
    <Modal open onClose={onClose} size="lg" title={data?.name ?? "Empresa"} description={data?.owner ? `${data.owner.name} · ${data.owner.email}` : undefined} icon={<Building2 className="h-5 w-5" />}>
      {loading && !data ? (
        <div className="space-y-3"><Skeleton className="h-20 w-full rounded-xl" /><SkeletonRows rows={4} /></div>
      ) : error || !data ? (
        <ErrorState message={error ?? "Erro"} onRetry={() => reload()} />
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Situação" value={<StateBadge state={data.state} />} />
            <Stat label="Clientes" value={data.clientsCount.toLocaleString("pt-BR")} />
            <Stat label="Agendamentos" value={data.totals.appointmentsTotal.toLocaleString("pt-BR")} hint={`${data.appointmentsLast30} nos últimos 30 dias`} />
            <Stat label="Faturou em 30 dias" value={formatCurrency(data.totals.revenueLast30Cents)} />
          </div>

          <Segmented
            id="admin-business-tab"
            value={tab}
            onChange={setTab}
            options={[
              { value: "license", label: "Licença", icon: <ShieldCheck /> },
              { value: "team", label: `Equipe (${data.users.length})`, icon: <Users /> },
              { value: "usage", label: "Uso", icon: <Activity /> },
              { value: "history", label: "Histórico", icon: <History /> },
            ]}
          />

          {tab === "license" && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-stone-100 bg-stone-50/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-stone-900">Plano {data.license.plan}{data.license.monthlyPriceCents > 0 && <span className="font-normal text-stone-500"> · {formatCurrency(data.license.monthlyPriceCents)}/mês</span>}</p>
                    <p className="text-sm"><ExpiryText license={data.license} /></p>
                    <p className="text-xs text-stone-500">{data.activeUsersCount} {data.activeUsersCount === 1 ? "usuário ativo" : "usuários ativos"}{data.license.maxUsers ? ` de ${data.license.maxUsers} permitidos` : " · sem limite"} · cliente desde {formatDate(data.createdAt)}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {data.license.status === "suspended" || data.license.status === "cancelled" ? (
                      <Button size="sm" variant="secondary" loading={busy === "active"} onClick={() => setStatus("active")}><RotateCcw className="h-4 w-4" /> Reativar</Button>
                    ) : (
                      <>
                        <Button size="sm" variant="outline" loading={busy === "suspended"} onClick={() => setStatus("suspended")}><Ban className="h-4 w-4" /> Suspender</Button>
                        <Button size="sm" variant="ghost" loading={busy === "cancelled"} onClick={() => setStatus("cancelled")} className="text-red-600">Cancelar</Button>
                      </>
                    )}
                  </div>
                </div>
                <div className="mt-4 border-t border-stone-200/70 pt-4">
                  <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-stone-700"><CalendarPlus className="h-4 w-4" /> Renovar rápido <span className="font-normal text-stone-500">(soma ao vencimento atual e deixa a licença ativa)</span></p>
                  <div className="flex flex-wrap gap-2">
                    {[7, 30, 90, 365].map((d) => (
                      <Button key={d} size="sm" variant="secondary" loading={busy === `extend-${d}`} disabled={!!busy} onClick={() => extend(d)}>+{d === 365 ? "1 ano" : `${d} dias`}</Button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <h4 className="mb-3 font-semibold text-stone-900">Editar licença</h4>
                <LicenseFields draft={current} onChange={setDraft} errors={showErrors ? errors : {}} />
                <div className="mt-4 flex justify-end gap-2">
                  {draft && <Button variant="ghost" onClick={() => { setDraft(null); setShowErrors(false); }}>Descartar</Button>}
                  <Button onClick={save} loading={busy === "save"} disabled={!draft || !!busy}><Save className="h-4 w-4" /> Salvar licença</Button>
                </div>
              </div>
            </div>
          )}

          {tab === "team" && (
            <ul className="divide-y divide-stone-100 rounded-2xl border border-stone-100">
              {data.users.map((u) => (
                <li key={u.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 font-medium text-stone-900">{u.name} {!u.active && <Badge tone="neutral">inativo</Badge>}</p>
                    <p className="truncate text-xs text-stone-500">{u.email} · {ROLE_LABEL[u.role]}</p>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => setResetFor({ id: u.id, name: u.name })}><KeyRound className="h-4 w-4" /> Redefinir senha</Button>
                </li>
              ))}
            </ul>
          )}

          {tab === "usage" && <BusinessUsage id={id} />}

          {tab === "history" && <LicenseHistory history={data.history} />}
        </div>
      )}
      <ResetPasswordModal businessId={id} user={resetFor} onClose={() => setResetFor(null)} />
    </Modal>
  );
}

/** Uso dos últimos 30 dias: ações, requisições à API e erros recentes (útil para suporte). */
function BusinessUsage({ id }: { id: string }) {
  const { data, loading, error, reload } = useResource(() => {
    const to = new Date();
    return adminMetricsApi.usageBusiness(id, { from: toDateInput(addDays(to, -29)), to: toDateInput(to) });
  }, [id]);

  if (loading && !data) return <SkeletonRows rows={4} />;
  if (error || !data) return <ErrorState message={error ?? "Erro"} onRetry={() => reload()} />;

  const sum = (f: (d: UsageBusiness["daily"][number]) => number) => data.daily.reduce((t, d) => t + f(d), 0);
  const actions = sum((d) => Object.values(d.activity ?? {}).reduce((a, b) => a + b, 0));
  const requests = data.requests.reduce((t, r) => t + r.requests, 0);
  const errors = data.requests.reduce((t, r) => t + r.errors, 0);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Entradas" value={sum((d) => d.logins).toLocaleString("pt-BR")} hint={`${sum((d) => d.loginFailures)} falhas`} />
        <Stat label="Ações no sistema" value={actions.toLocaleString("pt-BR")} />
        <Stat label="Agendamentos criados" value={sum((d) => d.appointmentsCreated).toLocaleString("pt-BR")} />
        <Stat label="Requisições à API" value={requests.toLocaleString("pt-BR")} hint={`${errors} com erro`} />
      </div>

      <div>
        <h4 className="mb-3 font-semibold text-stone-900">Requisições por dia (30 dias)</h4>
        {data.requests.length ? (
          <BarChart
            height="h-36"
            series={[{ label: "Requisições", color: "bg-brand-500" }, { label: "Erros", color: "bg-red-500" }]}
            format={(n) => n.toLocaleString("pt-BR")}
            points={data.requests.map((r) => ({ label: shortDay(r.day), title: shortDay(r.day), values: [r.requests, r.errors] }))}
          />
        ) : (
          <p className="py-4 text-center text-sm text-stone-400">Sem requisições registradas no período.</p>
        )}
      </div>

      <div>
        <h4 className="mb-3 font-semibold text-stone-900">Erros e lentidão recentes</h4>
        {data.recentErrors.length ? (
          <ul className="divide-y divide-stone-100 rounded-2xl border border-stone-100">
            {data.recentErrors.map((e) => (
              <li key={`${e.requestId}-${e.at}`} className="flex items-center gap-3 px-4 py-2.5">
                <Badge tone={e.status >= 500 ? "red" : "amber"}>{e.status}</Badge>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-[13px] text-stone-800">{e.method} {e.route}</p>
                  <p className="truncate text-xs text-stone-500">{e.message ?? (e.kind === "slow" ? "Resposta lenta" : "Erro")} · {e.requestId}</p>
                </div>
                <span className="shrink-0 text-xs text-stone-500">{formatDate(e.at, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-4 text-center text-sm text-stone-400">Nenhum erro recente.</p>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl border border-stone-100 p-3">
      <p className="text-xs text-stone-500">{label}</p>
      <div className="mt-1 font-semibold text-stone-900">{value}</div>
      {hint && <p className="text-xs text-stone-400">{hint}</p>}
    </div>
  );
}

const SNAP_LABEL: Record<keyof LicenseSnapshot, string> = { status: "Situação", plan: "Plano", expiresAt: "Vencimento", monthlyPriceCents: "Mensalidade", maxUsers: "Limite de usuários", notes: "Anotações" };

function snapValue(k: string, v: unknown) {
  if (v === null || v === undefined || v === "") return k === "expiresAt" ? "sem vencimento" : k === "maxUsers" ? "sem limite" : "—";
  if (k === "status") return STATUS_LABEL[v as keyof typeof STATUS_LABEL] ?? String(v);
  if (k === "expiresAt") return formatDate(String(v), { day: "2-digit", month: "2-digit", year: "numeric" });
  if (k === "monthlyPriceCents") return formatCurrency(Number(v));
  return String(v);
}

function LicenseHistory({ history }: { history: AdminBusinessDetail["history"] }) {
  if (!history.length) return <p className="py-6 text-center text-sm text-stone-400">Nenhuma alteração de licença registrada.</p>;
  const title: Record<string, string> = { license_update: "Licença alterada", license_extend: "Licença renovada", create: "Empresa criada", register: "Cadastro feito pelo site", update: "Dados da empresa alterados" };
  return (
    <ol className="space-y-3">
      {history.map((h) => {
        const d = h.details ?? {};
        const keys = (d.changed?.length ? d.changed : []).filter((k) => k in SNAP_LABEL) as (keyof LicenseSnapshot)[];
        return (
          <li key={h.id} className="rounded-xl border border-stone-100 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium text-stone-900">
                {title[h.action] ?? h.action}
                {h.action === "license_extend" && d.meta?.days ? ` (+${d.meta.days} dias)` : ""}
              </p>
              <p className="text-xs text-stone-500">{formatDate(h.createdAt)} {formatTime(h.createdAt)} · {d.actor?.name ?? "Sistema"}{d.actor?.kind === "platform" ? " (admin)" : ""}</p>
            </div>
            {keys.length > 0 && (
              <ul className="mt-2 space-y-0.5 text-sm text-stone-600">
                {keys.map((k) => (
                  <li key={k}>
                    {SNAP_LABEL[k]}: <span className="text-stone-400 line-through">{snapValue(k, d.before?.[k])}</span> → <strong className="font-medium text-stone-800">{snapValue(k, d.after?.[k])}</strong>
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function ResetPasswordModal({ businessId, user, onClose }: { businessId: string; user: { id: string; name: string } | null; onClose: () => void }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  function close() {
    setPassword("");
    setError(null);
    onClose();
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    if (password.length < 12) return setError("A senha precisa ter pelo menos 12 caracteres.");
    setBusy(true);
    try {
      await adminApi.resetPassword(businessId, user.id, password);
      toast({ kind: "success", title: "Senha redefinida", description: `Passe a nova senha para ${user.name}.` });
      close();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={!!user} onClose={close} size="sm" title="Redefinir senha" description={user ? `Nova senha para ${user.name}. A alteração aparece no log da empresa.` : undefined} icon={<KeyRound className="h-5 w-5" />}>
      <form onSubmit={submit} className="space-y-4">
        <Input label="Nova senha" type="text" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} hint="Mínimo de 12 caracteres." error={error ?? undefined} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={close}>Cancelar</Button>
          <Button type="submit" loading={busy}>Redefinir</Button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- nova empresa ---------- */

function CreateBusinessModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const empty = { businessName: "", ownerName: "", ownerEmail: "", ownerPassword: "" };
  const [form, setForm] = useState(empty);
  const [draft, setDraft] = useState<LicenseDraft>(() => draftFrom());
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const toast = useToast();

  const errors = {
    businessName: form.businessName.trim().length < 2 ? "Informe o nome da empresa." : undefined,
    ownerName: form.ownerName.trim().length < 2 ? "Informe o nome do responsável." : undefined,
    ownerEmail: !/^\S+@\S+\.\S+$/.test(form.ownerEmail.trim()) ? "E-mail inválido." : undefined,
    ownerPassword: form.ownerPassword.length < 12 ? "Mínimo de 12 caracteres." : undefined,
  };
  const licenseErrors = draftErrors(draft);
  const invalid = Object.values(errors).some(Boolean) || Object.keys(licenseErrors).length > 0;

  function close() {
    setForm(empty);
    setDraft(draftFrom());
    setShowErrors(false);
    setApiError(null);
    onClose();
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (invalid) return setShowErrors(true);
    setBusy(true);
    setApiError(null);
    try {
      const created = await adminApi.createBusiness({ ...form, businessName: form.businessName.trim(), ownerName: form.ownerName.trim(), ownerEmail: form.ownerEmail.trim(), license: draftToInput(draft) });
      toast({ kind: "success", title: "Empresa criada", description: `${created.name} já pode entrar com o e-mail do responsável.` });
      setForm(empty);
      setDraft(draftFrom());
      setShowErrors(false);
      onCreated(created.id);
    } catch (err) {
      setApiError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const err = (k: keyof typeof errors) => (showErrors ? errors[k] : undefined);

  return (
    <Modal
      open={open}
      onClose={close}
      size="lg"
      title="Nova empresa"
      description="Cria a empresa, o acesso do(a) proprietário(a) e a licença de uma vez."
      icon={<Plus className="h-5 w-5" />}
      footer={
        <>
          <Button variant="ghost" onClick={close}>Cancelar</Button>
          <Button type="submit" form="create-business" loading={busy}>Criar empresa</Button>
        </>
      }
    >
      <form id="create-business" onSubmit={submit} className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Input label="Nome da empresa" value={form.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })} error={err("businessName")} />
          </div>
          <Input label="Responsável" value={form.ownerName} onChange={(e) => setForm({ ...form, ownerName: e.target.value })} error={err("ownerName")} />
          <Input label="E-mail de acesso" type="email" value={form.ownerEmail} onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })} error={err("ownerEmail")} />
          <div className="sm:col-span-2">
            <Input label="Senha inicial" type="text" autoComplete="off" value={form.ownerPassword} onChange={(e) => setForm({ ...form, ownerPassword: e.target.value })} error={err("ownerPassword")} hint="Mínimo de 12 caracteres. Passe para o cliente trocar depois." />
          </div>
        </div>
        <div>
          <h4 className="mb-3 font-semibold text-stone-900">Licença</h4>
          <LicenseFields draft={draft} onChange={setDraft} errors={showErrors ? licenseErrors : {}} />
        </div>
        {apiError && <p className={cn("rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700")}>{apiError}</p>}
      </form>
    </Modal>
  );
}
