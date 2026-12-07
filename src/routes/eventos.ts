import type { FastifyInstance } from "fastify";
import { AppError, sendError } from "../lib/http.js";
import { eventoSchema } from "../schemas/index.js";

export async function eventosRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);
  app.addHook("onRequest", app.acesso("eventos"));

  app.get("/api/eventos", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      return app.prisma.eventoCalendario.findMany({ where: { empresaId }, orderBy: { data: "asc" } });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/api/eventos", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      const body = eventoSchema.parse(request.body);

      if (body.pedidoId) {
        const pedido = await app.prisma.pedido.findFirst({ where: { id: body.pedidoId, empresaId } });
        if (!pedido) throw new AppError(400, "Pedido inválido.");
      }

      const item = await app.prisma.eventoCalendario.create({
        data: { empresaId, titulo: body.titulo.trim(), data: body.data, hora: body.hora, tipo: body.tipo, pedidoId: body.pedidoId },
      });
      return reply.status(201).send(item);
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.put<{ Params: { id: string } }>("/api/eventos/:id", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      const body = eventoSchema.parse(request.body);

      const existing = await app.prisma.eventoCalendario.findFirst({ where: { id: request.params.id, empresaId } });
      if (!existing) throw new AppError(404, "Evento não encontrado.");

      if (body.pedidoId) {
        const pedido = await app.prisma.pedido.findFirst({ where: { id: body.pedidoId, empresaId } });
        if (!pedido) throw new AppError(400, "Pedido inválido.");
      }

      return app.prisma.eventoCalendario.update({
        where: { id: existing.id },
        data: { titulo: body.titulo.trim(), data: body.data, hora: body.hora, tipo: body.tipo, pedidoId: body.pedidoId },
      });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.delete<{ Params: { id: string } }>("/api/eventos/:id", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      const existing = await app.prisma.eventoCalendario.findFirst({ where: { id: request.params.id, empresaId } });
      if (!existing) throw new AppError(404, "Evento não encontrado.");
      await app.prisma.eventoCalendario.delete({ where: { id: existing.id } });
      return reply.status(204).send();
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
