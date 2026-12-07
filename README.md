# Bisky Backend

API multi-tenant para o ERP Bisky. Cada utilizador tem dados completamente isolados — clientes, produtos, pedidos, estoque e finanças pertencem apenas à conta autenticada.

## Stack

- **Fastify** — servidor HTTP
- **Prisma** — ORM
- **PostgreSQL** — base de dados
- **JWT** — autenticação
- **pnpm** — gestor de pacotes

## Pré-requisitos

- Node.js 20+
- pnpm
- PostgreSQL em execução

## Configuração

```bash
cd bisky-backend
cp .env.example .env
pnpm install
pnpm db:push
pnpm dev
```

Edite `.env` com a sua ligação PostgreSQL:

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/bisky?schema=public"
JWT_SECRET="um-segredo-longo-e-aleatorio-com-pelo-menos-32-caracteres"
PORT=3333
CORS_ORIGIN="http://localhost:3000"
```

## Scripts

| Comando | Descrição |
|---------|-----------|
| `pnpm dev` | Servidor em modo desenvolvimento |
| `pnpm build` | Compilar TypeScript |
| `pnpm start` | Executar build de produção |
| `pnpm db:push` | Sincronizar schema com a base de dados |
| `pnpm db:migrate` | Criar migração |
| `pnpm db:generate` | Gerar Prisma Client |
| `pnpm db:studio` | Abrir Prisma Studio |
| `pnpm test` | Todos os testes (unitários + API) |
| `pnpm test:unit` | Só os testes unitários (sem base de dados, ~1 s) |

## Testes

- `tests/unit/` — regras puras (acessos por plano, consumo de estoque). Não precisam de base de dados.
- `tests/api/` — a API completa via `app.inject`, contra a base de dados do `DATABASE_URL`.
  Cada corrida cria os seus próprios planos, empresas e utilizadores (nomes `TESTE …`, emails `@bisky-teste.invalid`)
  e apaga-os no fim; nunca toca em dados existentes. **Use uma base de desenvolvimento, nunca a de produção.**
  Com uma base remota (Neon) demoram alguns minutos.
- O frontend tem `pnpm test` em `bisky/` para o cálculo de custos (`lib/cost.ts`).

## Autenticação

Não há registo público: o super-admin do sistema cria a empresa e o seu utilizador administrador (painel `/admin`). Contas de empresa `suspensa` ou `expirada` não conseguem entrar.

### Login
```http
POST /auth/login
Content-Type: application/json

{ "email": "adelia@email.com", "password": "bolo123" }
```

Resposta (`GET /auth/me` devolve o mesmo objeto de utilizador):
```json
{
  "token": "eyJ...",
  "user": {
    "id": "...",
    "email": "adelia@email.com",
    "empresaId": "...",
    "perfil": "administrador",
    "isAdmin": false,
    "empresa": {
      "id": "...", "nome": "...", "estado": "trial",
      "plano": { "nome": "Pro", "temEquipa": true, "...": "..." }
    },
    "profile": { "nome": "Adélia Machava", "..." : "..." }
  }
}
```

Durante o `trial` todas as funcionalidades do plano ficam activas.

Use o token em todas as rotas protegidas:
```http
Authorization: Bearer <token>
```

## Rotas principais

| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/health` | Health check |
| GET | `/auth/me` | Utilizador autenticado |
| GET/PATCH | `/api/profile` | Perfil do utilizador |
| GET | `/api/bootstrap` | Todos os dados do tenant (carga inicial) |
| CRUD | `/api/clientes` | Clientes |
| CRUD | `/api/produtos` | Produtos |
| CRUD | `/api/ingredientes` | Ingredientes |
| CRUD | `/api/pedidos` | Pedidos |
| POST | `/api/pedidos/:id/consumir` | Aplicar consumo ao estoque |
| CRUD | `/api/movimentos` | Fluxo de caixa |
| CRUD | `/api/contas-pagar` | Contas a pagar |
| CRUD | `/api/eventos` | Calendário |
| CRUD | `/api/perdas` | Perdas de stock |
| CRUD | `/api/materiais` | Materiais |
| GET/POST/PATCH/DELETE | `/api/equipa` | Membros da empresa (administrador/gerente) |
| — | `/admin/*` | Empresas, utilizadores, planos, activações, auditoria e configurações (apenas `isAdmin`) |

## Sessão, segurança e acessos

- **Sessão longa:** o JWT dura 90 dias e é renovado em cada `GET /auth/me` (a app chama-o ao abrir), por isso quem usa o Bisky todos os dias nunca volta a fazer login. Em cada pedido o servidor revalida na base de dados se o utilizador está bloqueado, se a empresa está suspensa/expirada (e expira-a automaticamente quando a validade passa) e quais as telas permitidas.
- **Admin inicial:** `pnpm db:init` cria o admin com `ADMIN_EMAIL`/`ADMIN_PASSWORD` (ou `admin@bisky.co`/`admin123` por omissão). No primeiro login a app obriga a trocar email e senha (`PATCH /auth/credentials`).
- **Acessos por tela:** ao criar um membro da equipa escolhe-se a que telas tem acesso (`acessos`), limitadas pelo plano. O perfil `administrador` tem acesso total ao plano.
- **Força bruta:** `@fastify/rate-limit` — 10 tentativas de login por IP em 15 minutos e 300 pedidos/min globais. Se a API estiver atrás de proxy, `trustProxy` já está activo.

## Isolamento multi-tenant

O tenant é a **empresa**. Todas as entidades de negócio têm `empresaId`, e cada query filtra pelo `empresaId` do JWT — uma empresa nunca acede aos dados de outra. Vários utilizadores (`User`) podem pertencer à mesma empresa, com perfis `administrador`, `gerente`, `funcionario` ou `caixa`.

Ao apagar uma empresa, todos os seus dados são removidos em cascata (`onDelete: Cascade`).

## Estrutura

```
bisky-backend/
├── prisma/
│   └── schema.prisma
├── src/
│   ├── routes/       # Rotas HTTP
│   ├── services/     # Lógica de negócio
│   ├── schemas/      # Validação Zod
│   ├── plugins/      # Prisma, auth
│   └── lib/          # Utilitários
├── .env.example
└── package.json
```
