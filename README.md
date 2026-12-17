# Ateliê — Frontend

Sistema de gestão para negócios de serviço (salões, estúdios, ateliês…): clientes, agenda,
serviços, financeiro, equipe e importação de dados da V3. Multiempresa: cada empresa
(`businessId`) tem seus próprios usuários com perfis **Proprietário(a)**, **Administrador(a)**,
**Atendente** e **Profissional**.

Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · lucide-react · motion.

## Como rodar

```bash
npm install
cp .env.example .env.local   # ajuste API_URL para o endereço da API
npm run dev                  # http://localhost:3001 (a API usa a 3000)
```

| Variável | O que faz |
|---|---|
| `API_URL` | Endereço da API do Ateliê (ex.: `http://localhost:3000`). Repassado ao navegador pelo `next.config.ts` no build. |
| `NEXT_PUBLIC_DEMO_MODE` | `true` = tudo com dados de exemplo, sem backend. |

Também dá para testar sem backend pelo botão **“Explorar a demonstração”** na tela de entrada.

> O backend precisa liberar CORS para o endereço do frontend: no `.env` da API, `CORS_ORIGIN=http://localhost:3001`.

## O que está ligado à API

| Tela | Rotas |
|---|---|
| Entrar | `POST /api/auth/login`, `GET /api/auth/me` (JWT salvo no navegador; 401 desloga). A tela de cadastro foi retirada por enquanto: empresas novas só nascem no painel admin (`POST /api/admin/businesses`); a API não tem mais `/api/auth/register` |
| Nome da empresa | `GET/PUT /api/business` |
| Clientes | `GET/POST /api/clients`, `PUT/DELETE /api/clients/{id}` |
| Serviços | `GET/POST /api/services`, `PUT/DELETE /api/services/{id}` |
| Agenda | `GET/POST /api/appointments`, `PUT/DELETE /api/appointments/{id}`, `PATCH /api/appointments/{id}/status` |
| Financeiro e painel | `GET/POST /api/transactions`, `PUT/DELETE /api/transactions/{id}`, `GET /api/finance/summary` — clique em um lançamento para editar |
| Contas a pagar / a receber | `GET /api/finance/bills`, `/api/recurring` (contas avulsas, recorrentes e parceladas; pagar, pular, desfazer, editar, encerrar) |
| Notificações (sino + `/notificacoes`) | `GET /api/notifications` a cada 30 s e ao voltar para a aba, `POST /api/notifications/read`, `GET/PUT /api/notifications/settings` |
| Equipe | `GET/POST /api/users`, `PUT/DELETE /api/users/{id}` |
| Relatórios (owner/admin) | `GET /api/reports?from&to` — financeiro, atendimentos, serviços, equipe e clientes, com comparação ao período anterior |
| Logs de alterações (owner) | `GET /api/audit-logs` (filtros `from`, `to`, `userId`, `entityType`, `action`, `q`) e `GET /api/audit-logs/report` |
| Licença (aviso/bloqueio) | `license` vem em `/api/auth/me` e `/api/business`; um 403 com `code: "license_inactive"` mostra a tela de bloqueio |
| Painel admin (`/admin`) | `/api/admin/*` com token próprio (`atelie.admin.token`), separado da sessão das empresas |
| Uso do produto (`/admin/uso`) | `GET /api/admin/usage/overview`, `/series`, `/businesses/{id}` — MRR, funil de licenças, engajamento, adoção e rankings |
| Saúde da API (`/admin/saude`) | `GET /api/admin/observability/overview`, `/routes`, `/routes/series`, `/events`, `/events/{requestId}`, `/process` — erros, latência (P50/P95/P99), eventos e saúde do processo; busque pelo `X-Request-Id` de uma resposta |
| Indicador de conexão | `GET /api/health` |

Fora do modo demonstração tudo vai para a API. No modo demonstração, os mesmos arquivos de
`src/lib/api/` usam o "banco" local de `src/lib/api/mock/` (a escolha é feita por `pick()` em `mode.ts`).
O contrato completo está em `GET /api/openapi.json` no backend. Contas recorrentes e parceladas
precisam da API (no modo demonstração só aparecem as contas avulsas).

## Permissões

Definidas em `src/lib/permissions.ts`, espelhando as regras da API. O frontend só esconde o que a
pessoa não pode usar — quem garante é o backend.

## Estrutura

```
src/
  app/(auth)/        entrar
  app/(app)/         painel, agenda, clientes, servicos, financeiro, contas-a-pagar, contas-a-receber,
                     notificacoes, equipe, relatorios, logs
  app/admin/         painel da plataforma: entrar, visão geral, empresas e licenças, uso do produto, saúde da API, administradores
  components/ui/     botões, campos, modal, confirmação, toasts, skeletons, loader animado
  components/layout/ menu lateral, barra inferior (celular), avisos
  components/bills/  tela de contas, assistente de nova conta, pagar e editar recorrência
  components/notifications/ provedor (busca, pop-ups, navegador, som), sino e catálogo de tipos
  components/finance/ formulário de lançamento (criar/editar)
  lib/api/           um arquivo por recurso; http.ts trata token e erros
  lib/api/mock/      "banco" local do modo demonstração, separado por empresa
```
