import type { FastifyInstance } from "fastify";
import { sendError } from "../lib/http.js";

export async function bootstrapRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.get("/api/bootstrap", async (request, reply) => {
    try {
      const userId = request.user.sub;

      const [
        clientes,
        produtos,
        ingredientes,
        pedidos,
        contasPagar,
        movimentos,
        eventos,
        perdas,
        materiais,
        profile,
      ] = await Promise.all([
        app.prisma.cliente.findMany({ where: { userId }, orderBy: { nome: "asc" } }),
        app.prisma.produto.findMany({ where: { userId }, orderBy: { nome: "asc" } }),
        app.prisma.ingrediente.findMany({ where: { userId }, orderBy: { nome: "asc" } }),
        app.prisma.pedido.findMany({
          where: { userId },
          orderBy: { criadoEm: "desc" },
        }),
        app.prisma.contaPagar.findMany({
          where: { userId },
          orderBy: { vencimento: "asc" },
        }),
        app.prisma.movimentoCaixa.findMany({
          where: { userId },
          orderBy: { data: "desc" },
        }),
        app.prisma.eventoCalendario.findMany({
          where: { userId },
          orderBy: { data: "asc" },
        }),
        app.prisma.perda.findMany({
          where: { userId },
          orderBy: { data: "desc" },
        }),
        app.prisma.material.findMany({ where: { userId }, orderBy: { nome: "asc" } }),
        app.prisma.profile.findUnique({ where: { userId } }),
      ]);

      return {
        clientes,
        produtos,
        ingredientes,
        pedidos,
        contasPagar,
        movimentos,
        eventos,
        perdas,
        materiais,
        profile,
        gastoExtra: {},
      };
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
