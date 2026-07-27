import type { FastifyInstance } from "fastify";
import { AppError, sendError } from "../lib/http.js";

export async function bootstrapRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.get("/api/bootstrap", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      // Admins de sistema não têm empresa — devolvem store vazio
      if (!empresaId) {
        return { clientes: [], produtos: [], ingredientes: [], pedidos: [], contasPagar: [], movimentos: [], eventos: [], perdas: [], materiais: [], profile: null, gastoExtra: {} };
      }

      const empresaEstado = await app.prisma.empresa.findUnique({ where: { id: empresaId }, select: { estado: true } });
      if (empresaEstado?.estado === "suspensa") throw new AppError(403, "Empresa suspensa. Contacte o suporte.");
      if (empresaEstado?.estado === "expirada") throw new AppError(403, "Subscrição expirada. Contacte o suporte para renovação.");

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
        app.prisma.cliente.findMany({ where: { empresaId }, orderBy: { nome: "asc" } }),
        app.prisma.produto.findMany({ where: { empresaId }, orderBy: { nome: "asc" } }),
        app.prisma.ingrediente.findMany({ where: { empresaId }, orderBy: { nome: "asc" } }),
        app.prisma.pedido.findMany({ where: { empresaId }, orderBy: { criadoEm: "desc" } }),
        app.prisma.contaPagar.findMany({ where: { empresaId }, orderBy: { vencimento: "asc" } }),
        app.prisma.movimentoCaixa.findMany({ where: { empresaId }, orderBy: { data: "desc" } }),
        app.prisma.eventoCalendario.findMany({ where: { empresaId }, orderBy: { data: "asc" } }),
        app.prisma.perda.findMany({ where: { empresaId }, orderBy: { data: "desc" } }),
        app.prisma.material.findMany({ where: { empresaId }, orderBy: { nome: "asc" } }),
        app.prisma.profile.findUnique({ where: { userId: request.user.sub } }),
      ]);

      return { clientes, produtos, ingredientes, pedidos, contasPagar, movimentos, eventos, perdas, materiais, profile, gastoExtra: {} };
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
