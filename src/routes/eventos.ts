import type { FastifyInstance } from "fastify";
import { AppError, sendError } from "../lib/http.js";
import { eventoSchema } from "../schemas/index.js";

export async function eventosRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.get("/api/eventos", async (request, reply) => {
    try {
      return app.prisma.eventoCalendario.findMany({
        where: { userId: request.user.sub },
        orderBy: { data: "asc" },
      });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/api/eventos", async (request, reply) => {
    try {
      const body = eventoSchema.parse(request.body);
      const userId = request.user.sub;

      if (body.pedidoId) {
        const pedido = await app.prisma.pedido.findFirst({
          where: { id: body.pedidoId, userId },
        });
        if (!pedido) throw new AppError(400, "Pedido inválido.");
      }

      const item = await app.prisma.eventoCalendario.create({
        data: {
          userId,
          titulo: body.titulo.trim(),
          data: body.data,
          hora: body.hora,
          tipo: body.tipo,
          pedidoId: body.pedidoId,
        },
      });
      return reply.status(201).send(item);
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.put<{ Params: { id: string } }>("/api/eventos/:id", async (request, reply) => {
    try {
      const body = eventoSchema.parse(request.body);
      const userId = request.user.sub;

      const existing = await app.prisma.eventoCalendario.findFirst({
        where: { id: request.params.id, userId },
      });
      if (!existing) throw new AppError(404, "Evento não encontrado.");

      if (body.pedidoId) {
        const pedido = await app.prisma.pedido.findFirst({
          where: { id: body.pedidoId, userId },
        });
        if (!pedido) throw new AppError(400, "Pedido inválido.");
      }

      return app.prisma.eventoCalendario.update({
        where: { id: existing.id },
        data: {
          titulo: body.titulo.trim(),
          data: body.data,
          hora: body.hora,
          tipo: body.tipo,
          pedidoId: body.pedidoId,
        },
      });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.delete<{ Params: { id: string } }>("/api/eventos/:id", async (request, reply) => {
    try {
      const existing = await app.prisma.eventoCalendario.findFirst({
        where: { id: request.params.id, userId: request.user.sub },
      });
      if (!existing) throw new AppError(404, "Evento não encontrado.");
      await app.prisma.eventoCalendario.delete({ where: { id: existing.id } });
      return reply.status(204).send();
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
