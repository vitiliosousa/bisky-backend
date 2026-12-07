import type { FastifyInstance } from "fastify";
import { AppError, sendError } from "../lib/http.js";
import { movimentoSchema } from "../schemas/index.js";

export async function movimentosRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);
  app.addHook("onRequest", app.acesso("movimentos"));

  app.get("/api/movimentos", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      return app.prisma.movimentoCaixa.findMany({ where: { empresaId }, orderBy: { data: "desc" } });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/api/movimentos", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      const body = movimentoSchema.parse(request.body);
      const item = await app.prisma.movimentoCaixa.create({ data: { empresaId, ...body } });
      return reply.status(201).send(item);
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.put<{ Params: { id: string } }>("/api/movimentos/:id", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      const body = movimentoSchema.parse(request.body);
      const existing = await app.prisma.movimentoCaixa.findFirst({ where: { id: request.params.id, empresaId } });
      if (!existing) throw new AppError(404, "Movimento não encontrado.");
      return app.prisma.movimentoCaixa.update({ where: { id: existing.id }, data: body });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.delete<{ Params: { id: string } }>("/api/movimentos/:id", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      const existing = await app.prisma.movimentoCaixa.findFirst({ where: { id: request.params.id, empresaId } });
      if (!existing) throw new AppError(404, "Movimento não encontrado.");
      await app.prisma.movimentoCaixa.delete({ where: { id: existing.id } });
      return reply.status(204).send();
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
