import type { FastifyInstance } from "fastify";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { todayISO } from "../lib/crypto.js";
import { AppError, sendError } from "../lib/http.js";
import { itemPedidoSchema, pedidoSchema } from "../schemas/index.js";
import { consumoDoPedido, consumoMateriais } from "../services/consumo.js";

function parseJsonArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function resolveItens(
  bodyItens: unknown,
  existingItens: unknown,
): Prisma.InputJsonValue {
  const fromBody = parseJsonArray(bodyItens);
  if (fromBody.length) return fromBody as Prisma.InputJsonValue;
  return parseJsonArray(existingItens) as Prisma.InputJsonValue;
}

export async function pedidosRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.get("/api/pedidos", async (request, reply) => {
    try {
      return app.prisma.pedido.findMany({
        where: { userId: request.user.sub },
        orderBy: { criadoEm: "desc" },
      });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.get<{ Params: { id: string } }>("/api/pedidos/:id", async (request, reply) => {
    try {
      const pedido = await app.prisma.pedido.findFirst({
        where: { id: request.params.id, userId: request.user.sub },
      });
      if (!pedido) throw new AppError(404, "Pedido não encontrado.");
      return pedido;
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/api/pedidos", async (request, reply) => {
    try {
      const body = pedidoSchema.parse(request.body);
      const userId = request.user.sub;

      const cliente = await app.prisma.cliente.findFirst({
        where: { id: body.clienteId, userId },
      });
      if (!cliente) throw new AppError(400, "Cliente inválido.");

      const pedido = await app.prisma.pedido.create({
        data: {
          userId,
          clienteId: body.clienteId,
          itens: body.itens,
          dataEntrega: body.dataEntrega,
          hora: body.hora ?? "",
          valor: body.valor,
          pago: body.pago ?? 0,
          estado: body.estado ?? "pendente",
          criadoEm: todayISO(),
          estoqueConsumido: body.estoqueConsumido ?? false,
        },
      });
      return reply.status(201).send(pedido);
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.put<{ Params: { id: string } }>("/api/pedidos/:id", async (request, reply) => {
    try {
      const body = pedidoSchema
        .extend({ itens: z.array(itemPedidoSchema).optional() })
        .parse(request.body);
      const userId = request.user.sub;

      const existing = await app.prisma.pedido.findFirst({
        where: { id: request.params.id, userId },
      });
      if (!existing) throw new AppError(404, "Pedido não encontrado.");

      const cliente = await app.prisma.cliente.findFirst({
        where: { id: body.clienteId, userId },
      });
      if (!cliente) throw new AppError(400, "Cliente inválido.");

      const itens = resolveItens(body.itens, existing.itens);
      if (!Array.isArray(itens) || !itens.length) {
        throw new AppError(400, "Pedido sem itens.");
      }

      return app.prisma.pedido.update({
        where: { id: existing.id },
        data: {
          clienteId: body.clienteId,
          itens,
          dataEntrega: body.dataEntrega,
          hora: body.hora ?? "",
          valor: body.valor,
          pago: body.pago ?? 0,
          estado: body.estado ?? existing.estado,
          estoqueConsumido: body.estoqueConsumido ?? existing.estoqueConsumido,
        },
      });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.delete<{ Params: { id: string } }>("/api/pedidos/:id", async (request, reply) => {
    try {
      const existing = await app.prisma.pedido.findFirst({
        where: { id: request.params.id, userId: request.user.sub },
      });
      if (!existing) throw new AppError(404, "Pedido não encontrado.");
      await app.prisma.pedido.delete({ where: { id: existing.id } });
      return reply.status(204).send();
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post<{ Params: { id: string } }>(
    "/api/pedidos/:id/consumir",
    async (request, reply) => {
      try {
        const userId = request.user.sub;
        const pedido = await app.prisma.pedido.findFirst({
          where: { id: request.params.id, userId },
        });
        if (!pedido) throw new AppError(404, "Pedido não encontrado.");
        if (pedido.estado === "cancelado")
          throw new AppError(400, "Pedido cancelado — sem consumo.");
        if (pedido.estoqueConsumido)
          throw new AppError(400, "O estoque já foi aplicado a este pedido.");

        const [produtos, ingredientes, materiais] = await Promise.all([
          app.prisma.produto.findMany({ where: { userId } }),
          app.prisma.ingrediente.findMany({ where: { userId } }),
          app.prisma.material.findMany({ where: { userId } }),
        ]);

        const consumo = consumoDoPedido(pedido, produtos, ingredientes);
        const insuf = consumo.find((c) => {
          const ing = ingredientes.find((i) => i.id === c.ingredienteId)!;
          return ing.quantidadeAtual < c.quantidade;
        });
        if (insuf) {
          throw new AppError(400, `Estoque insuficiente de ${insuf.nome}.`);
        }

        const mats = consumoMateriais(pedido, produtos);

        await app.prisma.$transaction(async (tx) => {
          for (const c of consumo) {
            const ing = ingredientes.find((i) => i.id === c.ingredienteId)!;
            await tx.ingrediente.update({
              where: { id: ing.id },
              data: {
                quantidadeAtual:
                  Math.round((ing.quantidadeAtual - c.quantidade) * 1000) / 1000,
              },
            });
          }

          for (const [materialId, qtd] of mats) {
            const mat = materiais.find((m) => m.id === materialId);
            if (!mat) continue;
            await tx.material.update({
              where: { id: mat.id },
              data: {
                quantidade: Math.max(
                  0,
                  Math.round((mat.quantidade - qtd) * 1000) / 1000,
                ),
              },
            });
          }

          await tx.pedido.update({
            where: { id: pedido.id },
            data: { estoqueConsumido: true },
          });
        });

        return { ok: true, msg: "Estoque e materiais actualizados com o consumo do pedido." };
      } catch (error) {
        return sendError(reply, error);
      }
    },
  );
}
