"use client";

import { AnimatePresence, motion } from "motion/react";
import { Check, Clock, Plus, Scissors, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { RequirePermission } from "@/components/auth/require-permission";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/field";
import { Badge, Card, EmptyState, ErrorState, PageHeader, listItem } from "@/components/ui/misc";
import { Modal } from "@/components/ui/modal";
import { MoneyInput } from "@/components/ui/money-input";
import { RowMenu } from "@/components/ui/row-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useConfirm } from "@/components/ui/confirm";
import { useToast } from "@/components/ui/toast";
import { errorMessage } from "@/lib/api/http";
import { servicesApi } from "@/lib/api/services";
import type { Service, ServiceColor } from "@/lib/api/types";
import { useOnChange, useResource } from "@/lib/hooks";
import { SERVICE_COLORS, MAX_CENTS, TOO_HIGH, centsToInput, formatDuration, parseMoney } from "@/lib/labels";
import { cn, formatCurrency, normalize } from "@/lib/utils";

export default function ServicesPage() {
  return (
    <RequirePermission permission="services.view">
      <Services />
    </RequirePermission>
  );
}

function Services() {
  const { can } = useAuth();
  const manage = can("services.manage");
  const toast = useToast();
  const confirm = useConfirm();
  const { data, loading, error, reload, setData } = useResource(() => servicesApi.list());
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Service | null>(null);
  const [open, setOpen] = useState(false);

  const list = useMemo(() => (data ?? []).filter((s) => normalize(s.name).includes(normalize(query))), [data, query]);

  async function toggle(s: Service) {
    const next = { ...s, active: !s.active };
    setData((d) => d?.map((x) => (x.id === s.id ? next : x)));
    try {
      const { id, ...rest } = next;
      await servicesApi.update(id, rest);
    } catch (e) {
      setData((d) => d?.map((x) => (x.id === s.id ? s : x)));
      toast({ kind: "error", title: "Não foi possível alterar", description: errorMessage(e) });
    }
  }

  async function remove(s: Service) {
    if (!(await confirm({ title: "Excluir serviço?", description: `“${s.name}” deixará de aparecer na agenda. Atendimentos antigos continuam salvos.`, confirmLabel: "Excluir", danger: true }))) return;
    try {
      await servicesApi.remove(s.id);
      setData((d) => d?.filter((x) => x.id !== s.id));
      toast({ kind: "success", title: "Serviço excluído" });
    } catch (e) {
      toast({ kind: "error", title: "Não foi possível excluir", description: errorMessage(e) });
    }
  }

  return (
    <>
      <PageHeader
        icon={<Scissors className="h-6 w-6" />}
        title="Serviços"
        description="O que você oferece, quanto tempo leva e quanto custa."
        actions={
          manage && (
            <Button onClick={() => { setEditing(null); setOpen(true); }}>
              <Plus className="h-4 w-4" /> Novo serviço
            </Button>
          )
        }
      />

      <div className="relative mb-5 max-w-md">
        <Search className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-400" />
        <input value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Buscar serviço" placeholder="Buscar serviço…" className="h-11 w-full rounded-xl border border-stone-200 bg-white pr-3 pl-10 outline-none focus:border-brand-300 focus:ring-4 focus:ring-brand-100" />
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} className="p-5">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="mt-3 h-3 w-3/4" />
              <div className="mt-6 flex justify-between">
                <Skeleton className="h-6 w-20" />
                <Skeleton className="h-6 w-16" />
              </div>
            </Card>
          ))}
        </div>
      ) : error ? (
        <Card><ErrorState message={error} onRetry={() => reload()} /></Card>
      ) : !list.length ? (
        <Card>
          <EmptyState icon={<Scissors />} title={data?.length ? "Nenhum serviço encontrado" : "Cadastre seus serviços"} description="Com os serviços cadastrados, fica fácil marcar horários e saber quanto cobrar." action={manage && !data?.length && <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Novo serviço</Button>} />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <AnimatePresence>
            {list.map((s, i) => (
              <motion.div key={s.id} layout custom={i} variants={listItem} initial="hidden" animate="show" exit={{ opacity: 0, scale: 0.95 }} whileHover={{ y: -3 }}>
                <Card className={cn("relative h-full overflow-hidden border-l-4 p-5 transition-shadow hover:shadow-md", SERVICE_COLORS[s.color].border, !s.active && "opacity-60")}>
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold text-stone-900">{s.name}</h3>
                      {s.description && <p className="mt-1 line-clamp-2 text-sm text-stone-500">{s.description}</p>}
                    </div>
                    {manage && <RowMenu onEdit={() => { setEditing(s); setOpen(true); }} onDelete={() => remove(s)} />}
                  </div>
                  <div className="mt-5 flex items-center justify-between">
                    <span className="font-display text-2xl font-semibold text-stone-900">{formatCurrency(s.priceCents)}</span>
                    <Badge><Clock className="h-3 w-3" /> {formatDuration(s.durationMinutes)}</Badge>
                  </div>
                  {manage && (
                    <button onClick={() => toggle(s)} className="mt-4 flex items-center gap-2 text-sm text-stone-600">
                      <span className={cn("flex h-5 w-9 items-center rounded-full p-0.5 transition-colors", s.active ? "bg-emerald-500" : "bg-stone-300")}>
                        <motion.span layout className={cn("h-4 w-4 rounded-full bg-white shadow", s.active && "ml-auto")} transition={{ type: "spring", stiffness: 600, damping: 35 }} />
                      </span>
                      {s.active ? "Disponível para agendar" : "Pausado"}
                    </button>
                  )}
                </Card>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      <ServiceForm open={open} service={editing} onClose={() => setOpen(false)} onSaved={() => reload(true)} />
    </>
  );
}

const DURATIONS = [15, 30, 45, 60, 90, 120, 180];

function ServiceForm({ open, service, onClose, onSaved }: { open: boolean; service: Service | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState({ name: "", description: "", duration: 60, price: "", color: "plum" as ServiceColor });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useOnChange(open ? (service ?? "new") : null, (k) => {
    if (!k) return;
    setErrors({});
    setForm(service ? { name: service.name, description: service.description, duration: service.durationMinutes, price: centsToInput(service.priceCents), color: service.color } : { name: "", description: "", duration: 60, price: "", color: "plum" });
  });

  // Um serviço com outra duração (ex.: 75 min) também mostra a dele.
  const durations = service && !DURATIONS.includes(service.durationMinutes) ? [...DURATIONS, service.durationMinutes].sort((a, b) => a - b) : DURATIONS;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const priceCents = parseMoney(form.price);
    const errs: Record<string, string> = {};
    if (form.name.trim().length < 2) errs.name = "Dê um nome ao serviço.";
    if (!Number.isFinite(priceCents) || priceCents < 0) errs.price = "Digite um valor, por exemplo 90,00.";
    else if (priceCents > MAX_CENTS) errs.price = TOO_HIGH;
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      const body = { name: form.name.trim(), description: form.description.trim(), durationMinutes: form.duration, priceCents, color: form.color, active: service?.active ?? true };
      if (service) await servicesApi.update(service.id, body);
      else await servicesApi.create(body);
      toast({ kind: "success", title: service ? "Serviço atualizado" : "Serviço criado", description: body.name });
      onSaved();
      onClose();
    } catch (err) {
      toast({ kind: "error", title: "Não foi possível salvar", description: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={service ? "Editar serviço" : "Novo serviço"} icon={<Scissors className="h-5 w-5" />} footer={<><Button variant="outline" onClick={onClose}>Cancelar</Button><Button type="submit" form="service-form" loading={saving}>Salvar</Button></>}>
      <form id="service-form" onSubmit={submit} className="space-y-4">
        <Input label="Nome do serviço" placeholder="Ex.: Corte feminino" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={errors.name} autoFocus />
        <Textarea label="Descrição" optional placeholder="O que está incluso?" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="min-h-20" />
        <MoneyInput label="Preço" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} error={errors.price} />
        <div>
          <p className="mb-1.5 text-sm font-medium text-stone-700">Duração</p>
          <div className="flex flex-wrap gap-2">
            {durations.map((d) => (
              <button type="button" key={d} onClick={() => setForm({ ...form, duration: d })} className={cn("rounded-xl border px-3 py-2 text-sm font-medium transition", form.duration === d ? "border-brand-500 bg-brand-50 text-brand-800" : "border-stone-200 text-stone-600 hover:border-stone-300")}>
                {formatDuration(d)}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium text-stone-700">Cor na agenda</p>
          <div className="flex gap-2.5">
            {(Object.keys(SERVICE_COLORS) as ServiceColor[]).map((c) => (
              <motion.button whileTap={{ scale: 0.85 }} type="button" key={c} onClick={() => setForm({ ...form, color: c })} className={cn("flex h-9 w-9 items-center justify-center rounded-full text-white ring-offset-2 transition", SERVICE_COLORS[c].dot, form.color === c && "ring-2 ring-stone-800")} aria-label={SERVICE_COLORS[c].label} title={SERVICE_COLORS[c].label}>
                {form.color === c && <Check className="h-4 w-4" />}
              </motion.button>
            ))}
          </div>
        </div>
      </form>
    </Modal>
  );
}
