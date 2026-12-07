import type { FastifyInstance } from "fastify";
import { AppError, sendError } from "../lib/http.js";
import { materialSchema } from "../schemas/index.js";

export async function materiaisRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);
  app.addHook("onRequest", app.acesso("materiais"));

  app.get("/api/materiais", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      return app.prisma.material.findMany({ where: { empresaId }, orderBy: { nome: "asc" } });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/api/materiais", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      const body = materialSchema.parse(request.body);
      const item = await app.prisma.material.create({
        data: { empresaId, nome: body.nome.trim(), categoria: body.categoria.trim(), quantidade: body.quantidade, unidade: body.unidade.trim(), precoUnitario: body.precoUnitario, estoqueMinimo: body.estoqueMinimo },
      });
      return reply.status(201).send(item);
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.put<{ Params: { id: string } }>("/api/materiais/:id", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      const body = materialSchema.parse(request.body);
      const existing = await app.prisma.material.findFirst({ where: { id: request.params.id, empresaId } });
      if (!existing) throw new AppError(404, "Material não encontrado.");
      return app.prisma.material.update({
        where: { id: existing.id },
        data: { nome: body.nome.trim(), categoria: body.categoria.trim(), quantidade: body.quantidade, unidade: body.unidade.trim(), precoUnitario: body.precoUnitario, estoqueMinimo: body.estoqueMinimo },
      });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.delete<{ Params: { id: string } }>("/api/materiais/:id", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      const existing = await app.prisma.material.findFirst({ where: { id: request.params.id, empresaId } });
      if (!existing) throw new AppError(404, "Material não encontrado.");
      await app.prisma.material.delete({ where: { id: existing.id } });
      return reply.status(204).send();
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
