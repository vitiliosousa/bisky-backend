import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { AppError, sendError } from "../../lib/http.js";

const activacaoSchema = z.object({
  empresaId: z.string().min(1),
  planoId: z.string().min(1),
  dataInicio: z.string(),
  dataFim: z.string(),
});

export async function adminActivacoesRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.adminGuard);

  app.get("/admin/activacoes", async (request, reply) => {
    try {
      const activacoes = await app.prisma.activacao.findMany({
        include: {
          empresa: { select: { id: true, nome: true, responsavel: true, estado: true } },
          plano: { select: { id: true, nome: true } },
        },
        orderBy: { dataFim: "asc" },
      });
      return activacoes;
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/admin/activacoes", async (request, reply) => {
    try {
      const body = activacaoSchema.parse(request.body);
      const [empresa, plano] = await Promise.all([
        app.prisma.empresa.findUnique({ where: { id: body.empresaId } }),
        app.prisma.plano.findUnique({ where: { id: body.planoId } }),
      ]);
      if (!empresa) throw new AppError(400, "Empresa inválida.");
      if (!plano) throw new AppError(400, "Plano inválido.");

      const activacao = await app.prisma.$transaction(async (tx) => {
        const ac = await tx.activacao.create({
          data: {
            empresaId: body.empresaId,
            planoId: body.planoId,
            dataInicio: new Date(body.dataInicio),
            dataFim: new Date(body.dataFim),
          },
        });
        await tx.empresa.update({
          where: { id: body.empresaId },
          data: { planoId: body.planoId, dataExpiracao: new Date(body.dataFim), estado: "ativa" },
        });
        await tx.auditoriaAdmin.create({
          data: {
            tipo: "acesso_renovado",
            descricao: `Activação criada — plano "${plano.nome}" até ${body.dataFim}.`,
            empresaId: body.empresaId,
            adminId: request.user.sub,
          },
        });
        return ac;
      });
      return reply.status(201).send(activacao);
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.patch<{ Params: { id: string } }>("/admin/activacoes/:id", async (request, reply) => {
    try {
      const body = z.object({ dataFim: z.string() }).parse(request.body);
      const activacao = await app.prisma.activacao.findUnique({ where: { id: request.params.id } });
      if (!activacao) throw new AppError(404, "Activação não encontrada.");
      const updated = await app.prisma.$transaction(async (tx) => {
        const ac = await tx.activacao.update({ where: { id: activacao.id }, data: { dataFim: new Date(body.dataFim) } });
        await tx.empresa.update({ where: { id: activacao.empresaId }, data: { dataExpiracao: new Date(body.dataFim) } });
        await tx.auditoriaAdmin.create({
          data: { tipo: "validade_alterada", descricao: `Validade da activação alterada para ${body.dataFim}.`, empresaId: activacao.empresaId, adminId: request.user.sub },
        });
        return ac;
      });
      return updated;
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
