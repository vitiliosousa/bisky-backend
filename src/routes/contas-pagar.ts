import type { FastifyInstance } from "fastify";
import { AppError, sendError } from "../lib/http.js";
import { contaPagarSchema } from "../schemas/index.js";

export async function contasPagarRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.get("/api/contas-pagar", async (request, reply) => {
    try {
      return app.prisma.contaPagar.findMany({
        where: { userId: request.user.sub },
        orderBy: { vencimento: "asc" },
      });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/api/contas-pagar", async (request, reply) => {
    try {
      const body = contaPagarSchema.parse(request.body);
      const item = await app.prisma.contaPagar.create({
        data: {
          userId: request.user.sub,
          fornecedor: body.fornecedor.trim(),
          descricao: body.descricao?.trim() ?? "",
          valor: body.valor,
          vencimento: body.vencimento,
          paga: body.paga ?? false,
          recorrente: body.recorrente ?? false,
        },
      });
      return reply.status(201).send(item);
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.put<{ Params: { id: string } }>("/api/contas-pagar/:id", async (request, reply) => {
    try {
      const body = contaPagarSchema.parse(request.body);
      const existing = await app.prisma.contaPagar.findFirst({
        where: { id: request.params.id, userId: request.user.sub },
      });
      if (!existing) throw new AppError(404, "Conta não encontrada.");
      return app.prisma.contaPagar.update({
        where: { id: existing.id },
        data: {
          fornecedor: body.fornecedor.trim(),
          descricao: body.descricao?.trim() ?? "",
          valor: body.valor,
          vencimento: body.vencimento,
          paga: body.paga ?? false,
          recorrente: body.recorrente ?? false,
        },
      });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.delete<{ Params: { id: string } }>(
    "/api/contas-pagar/:id",
    async (request, reply) => {
      try {
        const existing = await app.prisma.contaPagar.findFirst({
          where: { id: request.params.id, userId: request.user.sub },
        });
        if (!existing) throw new AppError(404, "Conta não encontrada.");
        await app.prisma.contaPagar.delete({ where: { id: existing.id } });
        return reply.status(204).send();
      } catch (error) {
        return sendError(reply, error);
      }
    },
  );
}
