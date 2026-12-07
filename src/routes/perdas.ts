import type { FastifyInstance } from "fastify";
import { AppError, sendError } from "../lib/http.js";
import { perdaSchema } from "../schemas/index.js";
import { consumoDoPedido, consumoMateriais } from "../services/consumo.js";
import { abaterIngrediente, abaterMaterial, porId } from "../services/stock.js";

export async function perdasRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);
  app.addHook("onRequest", app.acesso("perdas"));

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
          await abaterIngrediente(tx, ingrediente.id, body.quantidade);
          return created;
        });

        return reply.status(201).send(perda);
      }

      const produto = await app.prisma.produto.findFirst({ where: { id: body.produtoId!, empresaId } });
      if (!produto) throw new AppError(400, "Produto inválido.");

      const ingredientes = await app.prisma.ingrediente.findMany({ where: { empresaId } });

      const fakePedido = { itens: [{ produtoId: produto.id, quantidade: body.quantidade }] };
      const consumo = porId(consumoDoPedido(fakePedido, [produto], ingredientes), (c) => c.ingredienteId);
      const mats = porId(consumoMateriais(fakePedido, [produto]), ([id]) => id);

      const perda = await app.prisma.$transaction(async (tx) => {
        const created = await tx.perda.create({
          data: { empresaId, tipo: "produto", produtoId: body.produtoId!, quantidade: body.quantidade, motivo: body.motivo.trim(), data: body.data },
        });
        for (const c of consumo) await abaterIngrediente(tx, c.ingredienteId, c.quantidade);
        for (const [materialId, qtd] of mats) await abaterMaterial(tx, empresaId, materialId, qtd);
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
