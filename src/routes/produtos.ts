import type { FastifyInstance } from "fastify";
import { AppError, sendError } from "../lib/http.js";
import { produtoSchema } from "../schemas/index.js";
import { unidadeBase } from "../services/consumo.js";

/** Rejeita linhas de receita cuja unidade não é convertível para a do ingrediente (ex.: g vs l). */
async function validarReceita(
  app: FastifyInstance,
  empresaId: string,
  receita: { ingredienteId: string; unidade: string }[],
) {
  if (!receita.length) return;
  const ings = await app.prisma.ingrediente.findMany({
    where: { empresaId, id: { in: receita.map((r) => r.ingredienteId) } },
    select: { id: true, nome: true, unidade: true },
  });
  for (const r of receita) {
    const ing = ings.find((i) => i.id === r.ingredienteId);
    if (!ing) throw new AppError(400, "Ingrediente inválido na receita.");
    if (unidadeBase(r.unidade) !== unidadeBase(ing.unidade)) {
      throw new AppError(400, `Unidade \"${r.unidade}\" incompatível com \"${ing.nome}\" (${ing.unidade}).`);
    }
  }
}

export async function produtosRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);
  app.addHook("onRequest", app.acesso("produtos"));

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
      await validarReceita(app, empresaId, body.receita);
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
          rendimento: body.rendimento ?? 1,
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
      await validarReceita(app, empresaId, body.receita);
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
          rendimento: body.rendimento ?? 1,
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
