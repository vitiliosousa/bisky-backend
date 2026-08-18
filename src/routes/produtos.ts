import type { FastifyInstance } from "fastify";
import { AppError, sendError } from "../lib/http.js";
import { produtoSchema } from "../schemas/index.js";

export async function produtosRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.get("/api/produtos", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      return app.prisma.produto.findMany({ where: { empresaId }, orderBy: { nome: "asc" } });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.get<{ Params: { id: string } }>("/api/produtos/:id", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      const produto = await app.prisma.produto.findFirst({ where: { id: request.params.id, empresaId } });
      if (!produto) throw new AppError(404, "Produto não encontrado.");
      return produto;
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/api/produtos", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      const body = produtoSchema.parse(request.body);
      const produto = await app.prisma.produto.create({
        data: {
          empresaId,
          nome: body.nome.trim(),
          categoria: body.categoria.trim(),
          preco: body.preco,
          receita: JSON.stringify(body.receita ?? []),
          modoPreparo: JSON.stringify(body.modoPreparo ?? []),
          materiaisNecessarios: JSON.stringify(body.materiaisNecessarios ?? []),
          tempoPreparoHoras: body.tempoPreparoHoras ?? 0,
        },
      });
      return reply.status(201).send(produto);
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.put<{ Params: { id: string } }>("/api/produtos/:id", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      const body = produtoSchema.parse(request.body);
      const existing = await app.prisma.produto.findFirst({ where: { id: request.params.id, empresaId } });
      if (!existing) throw new AppError(404, "Produto não encontrado.");
      return app.prisma.produto.update({
        where: { id: existing.id },
        data: {
          nome: body.nome.trim(),
          categoria: body.categoria.trim(),
          preco: body.preco,
          receita: JSON.stringify(body.receita ?? []),
          modoPreparo: JSON.stringify(body.modoPreparo ?? []),
          materiaisNecessarios: JSON.stringify(body.materiaisNecessarios ?? []),
          tempoPreparoHoras: body.tempoPreparoHoras ?? 0,
        },
      });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.delete<{ Params: { id: string } }>("/api/produtos/:id", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      const existing = await app.prisma.produto.findFirst({ where: { id: request.params.id, empresaId } });
      if (!existing) throw new AppError(404, "Produto não encontrado.");
      await app.prisma.produto.delete({ where: { id: existing.id } });
      return reply.status(204).send();
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
