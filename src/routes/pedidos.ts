import type { FastifyInstance } from "fastify";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { todayISO } from "../lib/crypto.js";
import { AppError, sendError } from "../lib/http.js";
import { itemPedidoSchema, pedidoSchema } from "../schemas/index.js";
import { registarNoCaixa } from "../services/caixa.js";
import { consumoDoPedido, consumoMateriais } from "../services/consumo.js";
import { abaterMaterial, porId, retirarIngrediente } from "../services/stock.js";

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

function resolveItens(bodyItens: unknown, existingItens: unknown): Prisma.InputJsonValue {
  const fromBody = parseJsonArray(bodyItens);
  if (fromBody.length) return fromBody as Prisma.InputJsonValue;
  return parseJsonArray(existingItens) as Prisma.InputJsonValue;
}

export async function pedidosRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);
  app.addHook("onRequest", app.acesso("pedidos"));

  app.get("/api/pedidos", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      return app.prisma.pedido.findMany({ where: { empresaId }, orderBy: { criadoEm: "desc" } });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.get<{ Params: { id: string } }>("/api/pedidos/:id", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      const pedido = await app.prisma.pedido.findFirst({ where: { id: request.params.id, empresaId } });
      if (!pedido) throw new AppError(404, "Pedido não encontrado.");
      return pedido;
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/api/pedidos", async (request, reply) => {
    try {
      const body = pedidoSchema.parse(request.body);
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");

      const cliente = await app.prisma.cliente.findFirst({ where: { id: body.clienteId, empresaId } });
      if (!cliente) throw new AppError(400, "Cliente inválido.");

      const pedido = await app.prisma.$transaction(async (tx) => {
        const criado = await tx.pedido.create({
          data: {
            empresaId,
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
        await registarNoCaixa(tx, {
          empresaId,
          tipo: "entrada",
          antes: 0,
          depois: criado.pago,
          descricao: `Pagamento — ${cliente.nome}`,
          data: body.dataPagamento ?? todayISO(),
          categoria: "Pedidos",
        });
        return criado;
      });
      return reply.status(201).send(pedido);
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.put<{ Params: { id: string } }>("/api/pedidos/:id", async (request, reply) => {
    try {
      const body = pedidoSchema.extend({ itens: z.array(itemPedidoSchema).optional() }).parse(request.body);
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");

      const existing = await app.prisma.pedido.findFirst({ where: { id: request.params.id, empresaId } });
      if (!existing) throw new AppError(404, "Pedido não encontrado.");

      const cliente = await app.prisma.cliente.findFirst({ where: { id: body.clienteId, empresaId } });
      if (!cliente) throw new AppError(400, "Cliente inválido.");

      const itens = resolveItens(body.itens, existing.itens);
      if (!Array.isArray(itens) || !itens.length) throw new AppError(400, "Pedido sem itens.");

      const pago = body.pago ?? existing.pago;
      return await app.prisma.$transaction(async (tx) => {
        // Só actualiza se o "pago" ainda for o que lemos: evita contar o mesmo pagamento duas vezes.
        const { count } = await tx.pedido.updateMany({
          where: { id: existing.id, pago: existing.pago },
          data: {
            clienteId: body.clienteId,
            itens,
            dataEntrega: body.dataEntrega,
            hora: body.hora ?? "",
            valor: body.valor,
            pago,
            estado: body.estado ?? existing.estado,
            // Só o consumo marca o pedido; um ecrã desactualizado não pode desmarcá-lo.
            estoqueConsumido: body.estoqueConsumido ? true : undefined,
          },
        });
        if (!count) throw new AppError(409, "O pagamento deste pedido mudou entretanto. Actualize e tente de novo.");
        await registarNoCaixa(tx, {
          empresaId,
          tipo: "entrada",
          antes: existing.pago,
          depois: pago,
          descricao: `Pagamento — ${cliente.nome}`,
          data: body.dataPagamento ?? todayISO(),
          categoria: "Pedidos",
        });
        return tx.pedido.findUniqueOrThrow({ where: { id: existing.id } });
      });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.delete<{ Params: { id: string } }>("/api/pedidos/:id", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      const existing = await app.prisma.pedido.findFirst({ where: { id: request.params.id, empresaId } });
      if (!existing) throw new AppError(404, "Pedido não encontrado.");
      await app.prisma.pedido.delete({ where: { id: existing.id } });
      return reply.status(204).send();
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post<{ Params: { id: string } }>("/api/pedidos/:id/consumir", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");

      const pedido = await app.prisma.pedido.findFirst({ where: { id: request.params.id, empresaId } });
      if (!pedido) throw new AppError(404, "Pedido não encontrado.");
      if (pedido.estado === "cancelado") throw new AppError(400, "Pedido cancelado — sem consumo.");
      if (pedido.estoqueConsumido) throw new AppError(400, "O estoque já foi aplicado a este pedido.");

      const [produtos, ingredientes] = await Promise.all([
        app.prisma.produto.findMany({ where: { empresaId } }),
        app.prisma.ingrediente.findMany({ where: { empresaId } }),
      ]);

      const consumo = porId(consumoDoPedido(pedido, produtos, ingredientes), (c) => c.ingredienteId);
      const mats = porId(consumoMateriais(pedido, produtos), ([id]) => id);

      await app.prisma.$transaction(async (tx) => {
        // Marca primeiro o pedido: de dois consumos simultâneos, só um avança.
        const { count } = await tx.pedido.updateMany({
          where: { id: pedido.id, estoqueConsumido: false },
          data: { estoqueConsumido: true },
        });
        if (!count) throw new AppError(400, "O estoque já foi aplicado a este pedido.");

        for (const c of consumo) {
          // Se faltar um ingrediente, a transacção inteira é anulada.
          if (!(await retirarIngrediente(tx, c.ingredienteId, c.quantidade))) {
            throw new AppError(400, `Estoque insuficiente de ${c.nome}.`);
          }
        }
        for (const [materialId, qtd] of mats) await abaterMaterial(tx, empresaId, materialId, qtd);
      });

      return { ok: true, msg: "Estoque e materiais actualizados com o consumo do pedido." };
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
