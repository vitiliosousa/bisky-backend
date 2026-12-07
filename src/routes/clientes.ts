import type { FastifyInstance } from "fastify";
import { AppError, sendError } from "../lib/http.js";
import { clienteSchema } from "../schemas/index.js";

export async function clientesRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);
  app.addHook("onRequest", app.acesso("clientes"));

  app.get("/api/clientes", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      return app.prisma.cliente.findMany({ where: { empresaId }, orderBy: { nome: "asc" } });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.get<{ Params: { id: string } }>("/api/clientes/:id", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      const cliente = await app.prisma.cliente.findFirst({ where: { id: request.params.id, empresaId } });
      if (!cliente) throw new AppError(404, "Cliente não encontrado.");
      return cliente;
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/api/clientes", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      const body = clienteSchema.parse(request.body);
      const cliente = await app.prisma.cliente.create({
        data: { empresaId, nome: body.nome.trim(), telefone: body.telefone?.trim() ?? "", endereco: body.endereco?.trim() ?? "" },
      });
      return reply.status(201).send(cliente);
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.put<{ Params: { id: string } }>("/api/clientes/:id", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      const body = clienteSchema.parse(request.body);
      const existing = await app.prisma.cliente.findFirst({ where: { id: request.params.id, empresaId } });
      if (!existing) throw new AppError(404, "Cliente não encontrado.");
      return app.prisma.cliente.update({
        where: { id: existing.id },
        data: { nome: body.nome.trim(), telefone: body.telefone?.trim() ?? "", endereco: body.endereco?.trim() ?? "" },
      });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.delete<{ Params: { id: string } }>("/api/clientes/:id", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      const existing = await app.prisma.cliente.findFirst({ where: { id: request.params.id, empresaId } });
      if (!existing) throw new AppError(404, "Cliente não encontrado.");
      await app.prisma.cliente.delete({ where: { id: existing.id } });
      return reply.status(204).send();
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
