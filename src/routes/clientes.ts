import type { FastifyInstance } from "fastify";
import { AppError, sendError } from "../lib/http.js";
import { clienteSchema } from "../schemas/index.js";

export async function clientesRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.get("/api/clientes", async (request, reply) => {
    try {
      return app.prisma.cliente.findMany({
        where: { userId: request.user.sub },
        orderBy: { nome: "asc" },
      });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.get<{ Params: { id: string } }>("/api/clientes/:id", async (request, reply) => {
    try {
      const cliente = await app.prisma.cliente.findFirst({
        where: { id: request.params.id, userId: request.user.sub },
      });
      if (!cliente) throw new AppError(404, "Cliente não encontrado.");
      return cliente;
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/api/clientes", async (request, reply) => {
    try {
      const body = clienteSchema.parse(request.body);
      const cliente = await app.prisma.cliente.create({
        data: {
          userId: request.user.sub,
          nome: body.nome.trim(),
          telefone: body.telefone?.trim() ?? "",
          endereco: body.endereco?.trim() ?? "",
        },
      });
      return reply.status(201).send(cliente);
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.put<{ Params: { id: string } }>("/api/clientes/:id", async (request, reply) => {
    try {
      const body = clienteSchema.parse(request.body);
      const existing = await app.prisma.cliente.findFirst({
        where: { id: request.params.id, userId: request.user.sub },
      });
      if (!existing) throw new AppError(404, "Cliente não encontrado.");

      return app.prisma.cliente.update({
        where: { id: existing.id },
        data: {
          nome: body.nome.trim(),
          telefone: body.telefone?.trim() ?? "",
          endereco: body.endereco?.trim() ?? "",
        },
      });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.delete<{ Params: { id: string } }>("/api/clientes/:id", async (request, reply) => {
    try {
      const existing = await app.prisma.cliente.findFirst({
        where: { id: request.params.id, userId: request.user.sub },
      });
      if (!existing) throw new AppError(404, "Cliente não encontrado.");
      await app.prisma.cliente.delete({ where: { id: existing.id } });
      return reply.status(204).send();
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
