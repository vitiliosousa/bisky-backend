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
cd backend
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

## Autenticação

### Registo
```http
POST /auth/register
Content-Type: application/json

{
  "email": "adelia@email.com",
  "password": "bolo123",
  "nome": "Adélia Machava"
}
```

### Login
```http
POST /auth/login
Content-Type: application/json

{
  "email": "adelia@email.com",
  "password": "bolo123"
}
```

Resposta:
```json
{
  "token": "eyJ...",
  "user": {
    "id": "...",
    "email": "adelia@email.com",
    "profile": { "nome": "Adélia Machava", ... }
  }
}
```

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

## Isolamento multi-tenant

Todas as entidades de negócio têm `userId` associado ao utilizador autenticado. Cada query filtra por `userId` do JWT — um utilizador nunca acede aos dados de outro.

Ao apagar um utilizador, todos os seus dados são removidos em cascata (`onDelete: Cascade`).

## Estrutura

```
backend/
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
