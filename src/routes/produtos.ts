import type { FastifyInstance } from "fastify";
import { AppError, sendError } from "../lib/http.js";
import { produtoSchema } from "../schemas/index.js";

export async function produtosRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.get("/api/produtos", async (request, reply) => {
    try {
      return app.prisma.produto.findMany({
        where: { userId: request.user.sub },
        orderBy: { nome: "asc" },
      });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.get<{ Params: { id: string } }>("/api/produtos/:id", async (request, reply) => {
    try {
      const produto = await app.prisma.produto.findFirst({
        where: { id: request.params.id, userId: request.user.sub },
      });
      if (!produto) throw new AppError(404, "Produto não encontrado.");
      return produto;
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/api/produtos", async (request, reply) => {
    try {
      const body = produtoSchema.parse(request.body);
      const produto = await app.prisma.produto.create({
        data: {
          userId: request.user.sub,
          nome: body.nome.trim(),
          categoria: body.categoria.trim(),
          preco: body.preco,
          receita: body.receita,
          modoPreparo: body.modoPreparo ?? [],
          materiaisNecessarios: body.materiaisNecessarios ?? [],
        },
      });
      return reply.status(201).send(produto);
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.put<{ Params: { id: string } }>("/api/produtos/:id", async (request, reply) => {
    try {
      const body = produtoSchema.parse(request.body);
      const existing = await app.prisma.produto.findFirst({
        where: { id: request.params.id, userId: request.user.sub },
      });
      if (!existing) throw new AppError(404, "Produto não encontrado.");
      return app.prisma.produto.update({
        where: { id: existing.id },
        data: {
          nome: body.nome.trim(),
          categoria: body.categoria.trim(),
          preco: body.preco,
          receita: body.receita,
          modoPreparo: body.modoPreparo ?? [],
          materiaisNecessarios: body.materiaisNecessarios ?? [],
        },
      });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/api/produtos/bulk", async (request, reply) => {
    try {
      const rows = produtoSchema.array().parse(request.body);
      const created = await Promise.all(
        rows.map((row) =>
          app.prisma.produto.create({
            data: {
              userId: request.user.sub,
              nome: row.nome.trim(),
              categoria: row.categoria.trim(),
              preco: row.preco,
              receita: row.receita,
              modoPreparo: row.modoPreparo ?? [],
              materiaisNecessarios: row.materiaisNecessarios ?? [],
            },
          }),
        ),
      );
      return reply.status(201).send(created);
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.delete<{ Params: { id: string } }>("/api/produtos/:id", async (request, reply) => {
    try {
      const existing = await app.prisma.produto.findFirst({
        where: { id: request.params.id, userId: request.user.sub },
      });
      if (!existing) throw new AppError(404, "Produto não encontrado.");
      await app.prisma.produto.delete({ where: { id: existing.id } });
      return reply.status(204).send();
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
