import type { FastifyInstance } from "fastify";
import { AppError, sendError } from "../lib/http.js";
import { materialSchema } from "../schemas/index.js";

export async function materiaisRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.get("/api/materiais", async (request, reply) => {
    try {
      return app.prisma.material.findMany({
        where: { userId: request.user.sub },
        orderBy: { nome: "asc" },
      });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/api/materiais", async (request, reply) => {
    try {
      const body = materialSchema.parse(request.body);
      const item = await app.prisma.material.create({
        data: {
          userId: request.user.sub,
          nome: body.nome.trim(),
          categoria: body.categoria.trim(),
          quantidade: body.quantidade,
          unidade: body.unidade.trim(),
          precoUnitario: body.precoUnitario,
          estoqueMinimo: body.estoqueMinimo,
        },
      });
      return reply.status(201).send(item);
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.put<{ Params: { id: string } }>("/api/materiais/:id", async (request, reply) => {
    try {
      const body = materialSchema.parse(request.body);
      const existing = await app.prisma.material.findFirst({
        where: { id: request.params.id, userId: request.user.sub },
      });
      if (!existing) throw new AppError(404, "Material não encontrado.");
      return app.prisma.material.update({
        where: { id: existing.id },
        data: {
          nome: body.nome.trim(),
          categoria: body.categoria.trim(),
          quantidade: body.quantidade,
          unidade: body.unidade.trim(),
          precoUnitario: body.precoUnitario,
          estoqueMinimo: body.estoqueMinimo,
        },
      });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.delete<{ Params: { id: string } }>("/api/materiais/:id", async (request, reply) => {
    try {
      const existing = await app.prisma.material.findFirst({
        where: { id: request.params.id, userId: request.user.sub },
      });
      if (!existing) throw new AppError(404, "Material não encontrado.");
      await app.prisma.material.delete({ where: { id: existing.id } });
      return reply.status(204).send();
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
