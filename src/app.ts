import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import rateLimit from "@fastify/rate-limit";
import Fastify from "fastify";
import type { Env } from "./env.js";
import { registerAuth } from "./plugins/auth.js";
import { registerPrisma } from "./plugins/prisma.js";
import { authRoutes } from "./routes/auth.js";
import { bootstrapRoutes } from "./routes/bootstrap.js";
import { clientesRoutes } from "./routes/clientes.js";
import { contasPagarRoutes } from "./routes/contas-pagar.js";
import { equipaRoutes } from "./routes/equipa.js";
import { eventosRoutes } from "./routes/eventos.js";
import { ingredientesRoutes } from "./routes/ingredientes.js";
import { materiaisRoutes } from "./routes/materiais.js";
import { movimentosRoutes } from "./routes/movimentos.js";
import { pedidosRoutes } from "./routes/pedidos.js";
import { perdasRoutes } from "./routes/perdas.js";
import { precificacaoRoutes } from "./routes/precificacao.js";
import { produtosRoutes } from "./routes/produtos.js";
import { profileRoutes } from "./routes/profile.js";
import { adminEmpresasRoutes } from "./routes/admin/empresas.js";
import { adminUtilizadoresRoutes } from "./routes/admin/utilizadores.js";
import { adminPlanosRoutes } from "./routes/admin/planos.js";
import { adminActivacoesRoutes } from "./routes/admin/activacoes.js";
import { adminAuditoriaRoutes } from "./routes/admin/auditoria.js";
import { adminConfiguracoesRoutes } from "./routes/admin/configuracoes.js";

export async function buildApp(env: Env, opts: { logger?: boolean } = {}) {
  const app = Fastify({ logger: opts.logger ?? true, trustProxy: true });

  await app.register(cors, {
    origin: env.CORS_ORIGIN,
    credentials: true,
    methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  });

  // Sessão longa (uso diário no telemóvel): o token é renovado em cada abertura da app (/auth/me).
  await app.register(jwt, { secret: env.JWT_SECRET, sign: { expiresIn: "90d" } });

  // Limite global generoso; rotas sensíveis (login) têm limites próprios.
  await app.register(rateLimit, { global: true, max: 300, timeWindow: "1 minute" });

  await registerPrisma(app);
  registerAuth(app);

  app.get("/health", async () => ({ status: "ok", service: "bisky-backend" }));

  // Rotas públicas / auth
  await app.register(authRoutes);

  // Rotas da app (empresa-scoped)
  await app.register(profileRoutes);
  await app.register(bootstrapRoutes);
  await app.register(clientesRoutes);
  await app.register(produtosRoutes);
  await app.register(ingredientesRoutes);
  await app.register(pedidosRoutes);
  await app.register(movimentosRoutes);
  await app.register(contasPagarRoutes);
  await app.register(eventosRoutes);
  await app.register(perdasRoutes);
  await app.register(precificacaoRoutes);
  await app.register(materiaisRoutes);
  await app.register(equipaRoutes);

  // Rotas de admin (isAdmin guard)
  await app.register(adminEmpresasRoutes);
  await app.register(adminUtilizadoresRoutes);
  await app.register(adminPlanosRoutes);
  await app.register(adminActivacoesRoutes);
  await app.register(adminAuditoriaRoutes);
  await app.register(adminConfiguracoesRoutes);

  return app;
}
