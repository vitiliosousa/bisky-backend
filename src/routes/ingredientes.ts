import type { FastifyInstance } from "fastify";
import { AppError, sendError } from "../lib/http.js";
import { compraSchema, ingredienteEdicaoSchema, ingredienteSchema } from "../schemas/index.js";

export async function ingredientesRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);
  app.addHook("onRequest", app.acesso("ingredientes"));

  app.get("/api/ingredientes", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      return app.prisma.ingrediente.findMany({ where: { empresaId }, orderBy: { nome: "asc" } });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/api/ingredientes", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      const body = ingredienteSchema.parse(request.body);
      const item = await app.prisma.ingrediente.create({ data: { empresaId, ...body } });
      return reply.status(201).send(item);
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.put<{ Params: { id: string } }>("/api/ingredientes/:id", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      const body = ingredienteEdicaoSchema.parse(request.body);
      const existing = await app.prisma.ingrediente.findFirst({ where: { id: request.params.id, empresaId } });
      if (!existing) throw new AppError(404, "Ingrediente não encontrado.");
      return app.prisma.ingrediente.update({ where: { id: existing.id }, data: body });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  // Entrada de stock: soma à quantidade que está na base de dados.
  app.post<{ Params: { id: string } }>("/api/ingredientes/:id/compra", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      const body = compraSchema.parse(request.body);
      const existing = await app.prisma.ingrediente.findFirst({ where: { id: request.params.id, empresaId } });
      if (!existing) throw new AppError(404, "Ingrediente não encontrado.");
      return await app.prisma.ingrediente.update({
        where: { id: existing.id },
        data: {
          quantidadeAtual: { increment: body.quantidade },
          quantidadeCompra: body.quantidade,
          precoCompra: body.preco,
        },
      });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/api/ingredientes/bulk", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      const rows = ingredienteSchema.array().parse(request.body);
      const created = await Promise.all(
        rows.map((row) => app.prisma.ingrediente.create({ data: { empresaId, ...row } })),
      );
      return reply.status(201).send(created);
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.delete<{ Params: { id: string } }>("/api/ingredientes/:id", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      const existing = await app.prisma.ingrediente.findFirst({ where: { id: request.params.id, empresaId } });
      if (!existing) throw new AppError(404, "Ingrediente não encontrado.");
      await app.prisma.ingrediente.delete({ where: { id: existing.id } });
      return reply.status(204).send();
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
