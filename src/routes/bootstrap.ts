import type { FastifyInstance } from "fastify";
import { podeAceder, type Recurso } from "../lib/acessos.js";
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
          plano: null, acessos: [], precificacao: null,
        };
      }

      const empresaInfo = await app.prisma.empresa.findUnique({
        where: { id: empresaId },
        select: { estado: true, nome: true, plano: true, ganhoMensal: true, despesasMensais: true, horasMensais: true },
      });
      if (empresaInfo?.estado === "suspensa") throw new AppError(403, "Empresa suspensa. Contacte o suporte.");
      if (empresaInfo?.estado === "expirada") throw new AppError(403, "Subscrição expirada. Contacte o suporte para renovação.");

      // Durante o trial há acesso total, independentemente do plano associado.
      const emTrial = empresaInfo?.estado === "trial";
      const plano = empresaInfo?.plano
        ? {
            nome: empresaInfo.plano.nome,
            temContasFinanceiras: emTrial || empresaInfo.plano.temContasFinanceiras,
            temRelatoriosAvancados: emTrial || empresaInfo.plano.temRelatoriosAvancados,
            temExportacao: emTrial || empresaInfo.plano.temExportacao,
            temEquipa: emTrial || empresaInfo.plano.temEquipa,
          }
        : null;

      // Só devolve os dados das áreas a que o utilizador tem acesso.
      const ler = <T,>(recurso: Recurso, query: () => Promise<T[]>): Promise<T[]> =>
        podeAceder(request.acessos, recurso, false) ? query() : Promise.resolve([]);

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
        ler("clientes", () => app.prisma.cliente.findMany({ where: { empresaId }, orderBy: { nome: "asc" } })),
        ler("produtos", () => app.prisma.produto.findMany({ where: { empresaId }, orderBy: { nome: "asc" } })),
        ler("ingredientes", () => app.prisma.ingrediente.findMany({ where: { empresaId }, orderBy: { nome: "asc" } })),
        ler("pedidos", () => app.prisma.pedido.findMany({ where: { empresaId }, orderBy: { criadoEm: "desc" } })),
        plano?.temContasFinanceiras
          ? ler("contas-pagar", () => app.prisma.contaPagar.findMany({ where: { empresaId }, orderBy: { vencimento: "asc" } }))
          : Promise.resolve([]),
        ler("movimentos", () => app.prisma.movimentoCaixa.findMany({ where: { empresaId }, orderBy: { data: "desc" } })),
        ler("eventos", () => app.prisma.eventoCalendario.findMany({ where: { empresaId }, orderBy: { data: "asc" } })),
        ler("perdas", () => app.prisma.perda.findMany({ where: { empresaId }, orderBy: { data: "desc" } })),
        ler("materiais", () => app.prisma.material.findMany({ where: { empresaId }, orderBy: { nome: "asc" } })),
        app.prisma.profile.findUnique({ where: { userId: request.user.sub } }),
      ]);

      const profileComNegocio = profile ? { ...profile, negocio: empresaInfo?.nome ?? "" } : null;
      // Só quem gere produtos vê quanto a confeitaria quer ganhar e gasta por mês.
      const precificacao =
        empresaInfo && podeAceder(request.acessos, "produtos", true)
          ? {
              ganhoMensal: empresaInfo.ganhoMensal,
              despesasMensais: empresaInfo.despesasMensais,
              horasMensais: empresaInfo.horasMensais,
            }
          : null;

      return { precificacao, clientes, produtos, ingredientes, pedidos, contasPagar, movimentos, eventos, perdas, materiais, profile: profileComNegocio, gastoExtra: {}, plano, acessos: request.acessos };
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
