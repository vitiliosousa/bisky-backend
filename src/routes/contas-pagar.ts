import type { FastifyInstance } from "fastify";
import { AppError, sendError } from "../lib/http.js";
import { contaPagarSchema } from "../schemas/index.js";

async function requireContasFinanceiras(app: FastifyInstance, empresaId: string) {
  const empresa = await app.prisma.empresa.findUnique({ where: { id: empresaId }, include: { plano: true } });
  // Durante o trial há acesso total, independentemente do plano associado.
  const temAcesso = empresa?.estado === "trial" || empresa?.plano.temContasFinanceiras;
  if (!temAcesso) {
    throw new AppError(403, "Contas a pagar/receber são exclusivas do plano Bisky Pro.");
  }
}

export async function contasPagarRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.get("/api/contas-pagar", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      await requireContasFinanceiras(app, empresaId);
      return app.prisma.contaPagar.findMany({ where: { empresaId }, orderBy: { vencimento: "asc" } });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/api/contas-pagar", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      await requireContasFinanceiras(app, empresaId);
      const body = contaPagarSchema.parse(request.body);
      const item = await app.prisma.contaPagar.create({
        data: {
          empresaId,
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
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      await requireContasFinanceiras(app, empresaId);
      const body = contaPagarSchema.parse(request.body);
      const existing = await app.prisma.contaPagar.findFirst({ where: { id: request.params.id, empresaId } });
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

  app.delete<{ Params: { id: string } }>("/api/contas-pagar/:id", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      await requireContasFinanceiras(app, empresaId);
      const existing = await app.prisma.contaPagar.findFirst({ where: { id: request.params.id, empresaId } });
      if (!existing) throw new AppError(404, "Conta não encontrada.");
      await app.prisma.contaPagar.delete({ where: { id: existing.id } });
      return reply.status(204).send();
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
