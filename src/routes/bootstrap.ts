import type { FastifyInstance } from "fastify";
import { AppError, sendError } from "../lib/http.js";

export async function bootstrapRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.get("/api/bootstrap", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      // Admins de sistema não têm empresa — devolvem store vazio
      if (!empresaId) {
        return {
          clientes: [], produtos: [], ingredientes: [], pedidos: [], contasPagar: [], movimentos: [], eventos: [], perdas: [], materiais: [], profile: null, gastoExtra: {},
          plano: null,
        };
      }

      const empresaInfo = await app.prisma.empresa.findUnique({
        where: { id: empresaId },
        select: { estado: true, nome: true, plano: true },
      });
      if (empresaInfo?.estado === "suspensa") throw new AppError(403, "Empresa suspensa. Contacte o suporte.");
      if (empresaInfo?.estado === "expirada") throw new AppError(403, "Subscrição expirada. Contacte o suporte para renovação.");

      // Durante o trial há acesso total, independentemente do plano associado.
      const emTrial = empresaInfo?.estado === "trial";
      const plano = empresaInfo?.plano
        ? {
            nome: empresaInfo.plano.nome,
            maxUtilizadores: empresaInfo.plano.maxUtilizadores,
            temContasFinanceiras: emTrial || empresaInfo.plano.temContasFinanceiras,
            temRelatoriosAvancados: emTrial || empresaInfo.plano.temRelatoriosAvancados,
            temExportacao: emTrial || empresaInfo.plano.temExportacao,
            temEquipa: emTrial || empresaInfo.plano.temEquipa,
          }
        : null;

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
        plano?.temContasFinanceiras
          ? app.prisma.contaPagar.findMany({ where: { empresaId }, orderBy: { vencimento: "asc" } })
          : Promise.resolve([]),
        app.prisma.movimentoCaixa.findMany({ where: { empresaId }, orderBy: { data: "desc" } }),
        app.prisma.eventoCalendario.findMany({ where: { empresaId }, orderBy: { data: "asc" } }),
        app.prisma.perda.findMany({ where: { empresaId }, orderBy: { data: "desc" } }),
        app.prisma.material.findMany({ where: { empresaId }, orderBy: { nome: "asc" } }),
        app.prisma.profile.findUnique({ where: { userId: request.user.sub } }),
      ]);

      const profileComNegocio = profile ? { ...profile, negocio: empresaInfo?.nome ?? "" } : null;
      return { clientes, produtos, ingredientes, pedidos, contasPagar, movimentos, eventos, perdas, materiais, profile: profileComNegocio, gastoExtra: {}, plano };
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
