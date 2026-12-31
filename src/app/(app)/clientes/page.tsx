"use client";

import { AnimatePresence, motion } from "motion/react";
import { MessageCircle, Phone, Plus, Search, StickyNote, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { RequirePermission } from "@/components/auth/require-permission";
import { ClientForm } from "@/components/clients/client-form";
import { Button } from "@/components/ui/button";
import { RowMenu } from "@/components/ui/row-menu";
import { Avatar, Badge, Card, EmptyState, ErrorState, PageHeader, listItem } from "@/components/ui/misc";
import { SkeletonRows } from "@/components/ui/skeleton";
import { useConfirm } from "@/components/ui/confirm";
import { useToast } from "@/components/ui/toast";
import { clientsApi } from "@/lib/api/clients";
import { errorMessage } from "@/lib/api/http";
import type { Client } from "@/lib/api/types";
import { useDebounced, useOpenFromUrl, useResource } from "@/lib/hooks";
import { formatDate, normalize, whatsappLink } from "@/lib/utils";

type Sort = "name" | "recent";

export default function ClientsPage() {
  return (
    <RequirePermission permission="clients.view">
      <Clients />
    </RequirePermission>
  );
}

function Clients() {
  const { can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const { data, loading, error, reload, setData } = useResource(() => clientsApi.list());
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("name");
  const [editing, setEditing] = useState<Client | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const q = useDebounced(query);

  const list = useMemo(() => {
    const items = (data ?? []).filter((c) => !q || normalize(`${c.name} ${c.phone ?? ""} ${c.notes ?? ""}`).includes(normalize(q)));
    return items.sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name, "pt-BR") : b.created_at.localeCompare(a.created_at)));
  }, [data, q, sort]);

  const openNew = () => {
    setEditing(null);
    setFormOpen(true);
  };
  useOpenFromUrl(can("clients.create"), openNew);
  const openEdit = (c: Client) => {
    setEditing(c);
    setFormOpen(true);
  };

  async function remove(c: Client) {
    const ok = await confirm({
      title: "Excluir cliente?",
      description: `${c.name} será removido(a) da sua lista. Essa ação não pode ser desfeita.`,
      confirmLabel: "Sim, excluir",
      danger: true,
    });
    if (!ok) return;
    const previous = data;
    setData((d) => d?.filter((x) => x.id !== c.id));
    try {
      await clientsApi.remove(c.id);
      toast({ kind: "success", title: "Cliente excluído", description: c.name });
    } catch (e) {
      setData(previous);
      toast({ kind: "error", title: "Não foi possível excluir", description: errorMessage(e) });
    }
  }

  return (
    <>
      <PageHeader
        icon={<Users className="h-6 w-6" />}
        title="Clientes"
        description={data ? `${data.length} ${data.length === 1 ? "cliente cadastrado" : "clientes cadastrados"}` : "Quem você atende"}
        actions={
          can("clients.create") && (
            <Button onClick={openNew}>
              <Plus className="h-4 w-4" /> Novo cliente
            </Button>
          )
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-stone-100 p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Buscar cliente"
              placeholder="Buscar por nome, telefone ou observação…"
              className="h-11 w-full rounded-xl border border-stone-200 bg-stone-50/60 pr-3 pl-10 text-[15px] outline-none focus:border-brand-300 focus:bg-white focus:ring-4 focus:ring-brand-100"
            />
          </div>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-11 rounded-xl border border-stone-200 bg-white px-3 text-sm text-stone-700" aria-label="Ordenar">
            <option value="name">Ordem alfabética</option>
            <option value="recent">Mais recentes primeiro</option>
          </select>
        </div>

        {loading ? (
          <SkeletonRows rows={6} />
        ) : error ? (
          <ErrorState message={error} onRetry={() => reload()} />
        ) : !data?.length ? (
          <EmptyState
            icon={<Users />}
            title="Nenhum cliente ainda"
            description="Cadastre seu primeiro cliente para começar a agendar atendimentos."
            action={can("clients.create") && <Button onClick={openNew}><Plus className="h-4 w-4" /> Cadastrar cliente</Button>}
          />
        ) : !list.length ? (
          <EmptyState icon={<Search />} title="Nada encontrado" description={`Nenhum cliente corresponde a “${query}”.`} action={<Button variant="secondary" onClick={() => setQuery("")}>Limpar busca</Button>} />
        ) : (
          <ul className="divide-y divide-stone-100">
            <AnimatePresence initial={true}>
              {list.map((c, i) => (
                <motion.li key={c.id} layout custom={i} variants={listItem} initial="hidden" animate="show" exit={{ opacity: 0, x: -30, transition: { duration: 0.2 } }} className="group flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-stone-50/70 sm:px-5">
                  <Avatar name={c.name} />
                  <button className="min-w-0 flex-1 text-left" onClick={() => can("clients.edit") && openEdit(c)} disabled={!can("clients.edit")}>
                    <p className="truncate font-medium text-stone-900">{c.name}</p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-stone-500">
                      {c.phone ? (
                        <span className="flex items-center gap-1">
                          <Phone className="h-3.5 w-3.5" /> {c.phone}
                        </span>
                      ) : (
                        <span className="text-stone-400">Sem telefone</span>
                      )}
                      {c.notes && (
                        <span className="flex max-w-xs items-center gap-1 truncate" title={c.notes}>
                          <StickyNote className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{c.notes}</span>
                        </span>
                      )}
                    </div>
                  </button>
                  <Badge className="hidden md:inline-flex">desde {formatDate(c.created_at, { month: "short", year: "numeric" })}</Badge>
                  <div className="flex items-center gap-1">
                    {c.phone ? (
                      <a href={whatsappLink(c.phone)} target="_blank" rel="noreferrer" className="rounded-lg p-2 text-emerald-600 hover:bg-emerald-50" title="Chamar no WhatsApp" aria-label={`Chamar ${c.name} no WhatsApp`}>
                        <MessageCircle className="h-4.5 w-4.5" />
                      </a>
                    ) : (
                      <span className="w-[34px]" />
                    )}
                    <RowMenu onEdit={can("clients.edit") ? () => openEdit(c) : undefined} onDelete={can("clients.delete") ? () => remove(c) : undefined} />
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </Card>

      <ClientForm open={formOpen} client={editing} onClose={() => setFormOpen(false)} onSaved={() => reload(true)} />
    </>
  );
}
