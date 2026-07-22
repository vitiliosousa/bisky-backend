import type { FastifyInstance } from "fastify";
import { AppError, sendError } from "../lib/http.js";
import { perdaSchema } from "../schemas/index.js";

export async function perdasRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.get("/api/perdas", async (request, reply) => {
    try {
      return app.prisma.perda.findMany({
        where: { userId: request.user.sub },
        orderBy: { data: "desc" },
      });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/api/perdas", async (request, reply) => {
    try {
      const body = perdaSchema.parse(request.body);
      const userId = request.user.sub;

      const ingrediente = await app.prisma.ingrediente.findFirst({
        where: { id: body.ingredienteId, userId },
      });
      if (!ingrediente) throw new AppError(400, "Ingrediente inválido.");

      const perda = await app.prisma.$transaction(async (tx) => {
        const created = await tx.perda.create({
          data: {
            userId,
            ingredienteId: body.ingredienteId,
            quantidade: body.quantidade,
            motivo: body.motivo.trim(),
            data: body.data,
          },
        });

        await tx.ingrediente.update({
          where: { id: ingrediente.id },
          data: {
            quantidadeAtual: Math.max(
              0,
              Math.round((ingrediente.quantidadeAtual - body.quantidade) * 1000) / 1000,
            ),
          },
        });

        return created;
      });

      return reply.status(201).send(perda);
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.delete<{ Params: { id: string } }>("/api/perdas/:id", async (request, reply) => {
    try {
      const existing = await app.prisma.perda.findFirst({
        where: { id: request.params.id, userId: request.user.sub },
      });
      if (!existing) throw new AppError(404, "Perda não encontrada.");
      await app.prisma.perda.delete({ where: { id: existing.id } });
      return reply.status(204).send();
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
