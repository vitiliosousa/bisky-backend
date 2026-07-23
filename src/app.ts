import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import Fastify from "fastify";
import type { Env } from "./env.js";
import { registerAuth } from "./plugins/auth.js";
import { registerPrisma } from "./plugins/prisma.js";
import { authRoutes } from "./routes/auth.js";
import { bootstrapRoutes } from "./routes/bootstrap.js";
import { clientesRoutes } from "./routes/clientes.js";
import { contasPagarRoutes } from "./routes/contas-pagar.js";
import { eventosRoutes } from "./routes/eventos.js";
import { ingredientesRoutes } from "./routes/ingredientes.js";
import { materiaisRoutes } from "./routes/materiais.js";
import { movimentosRoutes } from "./routes/movimentos.js";
import { pedidosRoutes } from "./routes/pedidos.js";
import { perdasRoutes } from "./routes/perdas.js";
import { produtosRoutes } from "./routes/produtos.js";
import { profileRoutes } from "./routes/profile.js";

export async function buildApp(env: Env) {
  const app = Fastify({
    logger: true,
  });

  await app.register(cors, {
    origin: env.CORS_ORIGIN,
    credentials: true,
    methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  });

  await app.register(jwt, {
    secret: env.JWT_SECRET,
  });

  await registerPrisma(app);
  registerAuth(app);

  app.get("/health", async () => ({ status: "ok", service: "bisky-backend" }));

  await app.register(authRoutes);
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
  await app.register(materiaisRoutes);

  return app;
}
