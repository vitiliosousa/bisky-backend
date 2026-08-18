import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { AppError, sendError } from "../../lib/http.js";

const planoSchema = z.object({
  nome: z.string().min(1),
  descricao: z.string().optional(),
  maxUtilizadores: z.number().int().positive().nullable().optional(),
  maxPedidos: z.number().int().positive().nullable().optional(),
  preco: z.number().positive(),
  ativo: z.boolean().optional(),
  temContasFinanceiras: z.boolean().optional(),
  temRelatoriosAvancados: z.boolean().optional(),
  temExportacao: z.boolean().optional(),
  temEquipa: z.boolean().optional(),
});

export async function adminPlanosRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.adminGuard);

  app.get("/admin/planos", async (request, reply) => {
    try {
      const planos = await app.prisma.plano.findMany({ orderBy: { preco: "asc" } });
      const empresasCounts = await app.prisma.empresa.groupBy({
        by: ["planoId"],
        where: { estado: { in: ["ativa", "trial"] } },
        _count: { id: true },
      });
      const countsMap = Object.fromEntries(empresasCounts.map(e => [e.planoId, e._count.id]));
      return planos.map(p => ({ ...p, empresasActivas: countsMap[p.id] ?? 0 }));
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/admin/planos", async (request, reply) => {
    try {
      const body = planoSchema.parse(request.body);
      const plano = await app.prisma.plano.create({
        data: {
          nome: body.nome.trim(),
          descricao: body.descricao?.trim() ?? "",
          maxUtilizadores: body.maxUtilizadores ?? null,
          maxPedidos: body.maxPedidos ?? null,
          preco: body.preco,
          ativo: body.ativo ?? true,
          temContasFinanceiras: body.temContasFinanceiras ?? true,
          temRelatoriosAvancados: body.temRelatoriosAvancados ?? true,
          temExportacao: body.temExportacao ?? true,
          temEquipa: body.temEquipa ?? true,
        },
      });
      return reply.status(201).send(plano);
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.patch<{ Params: { id: string } }>("/admin/planos/:id", async (request, reply) => {
    try {
      const body = planoSchema.partial().parse(request.body);
      const plano = await app.prisma.plano.findUnique({ where: { id: request.params.id } });
      if (!plano) throw new AppError(404, "Plano não encontrado.");
      return app.prisma.plano.update({ where: { id: plano.id }, data: body });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.delete<{ Params: { id: string } }>("/admin/planos/:id", async (request, reply) => {
    try {
      const plano = await app.prisma.plano.findUnique({ where: { id: request.params.id } });
      if (!plano) throw new AppError(404, "Plano não encontrado.");
      const emUso = await app.prisma.empresa.count({ where: { planoId: plano.id, estado: { in: ["ativa", "trial"] } } });
      if (emUso > 0) throw new AppError(400, "Não é possível apagar um plano com empresas activas.");
      await app.prisma.plano.delete({ where: { id: plano.id } });
      return reply.status(204).send();
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
