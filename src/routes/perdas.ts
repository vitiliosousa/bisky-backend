import type { FastifyInstance } from "fastify";
import { AppError, sendError } from "../lib/http.js";
import { perdaSchema } from "../schemas/index.js";
import { consumoDoPedido, consumoMateriais } from "../services/consumo.js";

export async function perdasRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.get("/api/perdas", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      return app.prisma.perda.findMany({ where: { empresaId }, orderBy: { data: "desc" } });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/api/perdas", async (request, reply) => {
    try {
      const body = perdaSchema.parse(request.body);
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      const tipo = body.tipo ?? "ingrediente";

      if (tipo === "ingrediente") {
        const ingrediente = await app.prisma.ingrediente.findFirst({ where: { id: body.ingredienteId!, empresaId } });
        if (!ingrediente) throw new AppError(400, "Ingrediente inválido.");

        const perda = await app.prisma.$transaction(async (tx) => {
          const created = await tx.perda.create({
            data: { empresaId, tipo: "ingrediente", ingredienteId: body.ingredienteId!, quantidade: body.quantidade, motivo: body.motivo.trim(), data: body.data },
          });
          await tx.ingrediente.update({
            where: { id: ingrediente.id },
            data: { quantidadeAtual: Math.max(0, Math.round((ingrediente.quantidadeAtual - body.quantidade) * 1000) / 1000) },
          });
          return created;
        });

        return reply.status(201).send(perda);
      }

      const produto = await app.prisma.produto.findFirst({ where: { id: body.produtoId!, empresaId } });
      if (!produto) throw new AppError(400, "Produto inválido.");

      const [ingredientes, materiais] = await Promise.all([
        app.prisma.ingrediente.findMany({ where: { empresaId } }),
        app.prisma.material.findMany({ where: { empresaId } }),
      ]);

      const fakePedido = { itens: [{ produtoId: produto.id, quantidade: body.quantidade }] };
      const consumo = consumoDoPedido(fakePedido, [produto], ingredientes);
      const mats = consumoMateriais(fakePedido, [produto]);

      const perda = await app.prisma.$transaction(async (tx) => {
        const created = await tx.perda.create({
          data: { empresaId, tipo: "produto", produtoId: body.produtoId!, quantidade: body.quantidade, motivo: body.motivo.trim(), data: body.data },
        });
        for (const c of consumo) {
          const ing = ingredientes.find((i) => i.id === c.ingredienteId)!;
          await tx.ingrediente.update({
            where: { id: ing.id },
            data: { quantidadeAtual: Math.max(0, Math.round((ing.quantidadeAtual - c.quantidade) * 1000) / 1000) },
          });
        }
        for (const [materialId, qtd] of mats) {
          const mat = materiais.find((m) => m.id === materialId);
          if (!mat) continue;
          await tx.material.update({
            where: { id: mat.id },
            data: { quantidade: Math.max(0, Math.round((mat.quantidade - qtd) * 1000) / 1000) },
          });
        }
        return created;
      });

      return reply.status(201).send(perda);
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.delete<{ Params: { id: string } }>("/api/perdas/:id", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      const existing = await app.prisma.perda.findFirst({ where: { id: request.params.id, empresaId } });
      if (!existing) throw new AppError(404, "Perda não encontrada.");
      await app.prisma.perda.delete({ where: { id: existing.id } });
      return reply.status(204).send();
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
