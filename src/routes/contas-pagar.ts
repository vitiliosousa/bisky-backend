import type { FastifyInstance } from "fastify";
import { todayISO } from "../lib/crypto.js";
import { AppError, sendError } from "../lib/http.js";
import { contaPagarSchema } from "../schemas/index.js";
import { maisMeses, registarNoCaixa } from "../services/caixa.js";

const descricaoCaixa = (c: { fornecedor: string; descricao: string }) =>
  c.descricao ? `${c.fornecedor} — ${c.descricao}` : c.fornecedor;

async function requireContasFinanceiras(app: FastifyInstance, empresaId: string) {
  const empresa = await app.prisma.empresa.findUnique({ where: { id: empresaId }, include: { plano: true } });
  // Durante o trial há acesso total, independentemente do plano associado.
  const temAcesso = empresa?.estado === "trial" || empresa?.plano.temContasFinanceiras;
  if (!temAcesso) {
    throw new AppError(403, "Contas a pagar/receber são não estão incluídas no seu plano.");
  }
}

export async function contasPagarRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);
  app.addHook("onRequest", app.acesso("contas-pagar"));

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
      const item = await app.prisma.$transaction(async (tx) => {
        const criada = await tx.contaPagar.create({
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
        await registarNoCaixa(tx, {
          empresaId,
          tipo: "saida",
          antes: 0,
          depois: criada.paga ? criada.valor : 0,
          descricao: descricaoCaixa(criada),
          data: body.dataPagamento ?? todayISO(),
          categoria: "Fornecedores",
        });
        return criada;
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
      return await app.prisma.$transaction(async (tx) => {
        const { count } = await tx.contaPagar.updateMany({
          where: { id: existing.id, paga: existing.paga, valor: existing.valor },
          data: {
            fornecedor: body.fornecedor.trim(),
            descricao: body.descricao?.trim() ?? "",
            valor: body.valor,
            vencimento: body.vencimento,
            paga: body.paga ?? false,
            recorrente: body.recorrente ?? false,
          },
        });
        if (!count) throw new AppError(409, "Esta conta mudou entretanto. Actualize e tente de novo.");
        const conta = await tx.contaPagar.findUniqueOrThrow({ where: { id: existing.id } });
        await registarNoCaixa(tx, {
          empresaId,
          tipo: "saida",
          antes: existing.paga ? existing.valor : 0,
          depois: conta.paga ? conta.valor : 0,
          descricao: descricaoCaixa(conta),
          data: body.dataPagamento ?? todayISO(),
          categoria: "Fornecedores",
        });

        // Conta recorrente acabada de pagar: cria a do mês seguinte (uma só vez).
        if (!existing.paga && conta.paga && conta.recorrente) {
          const seguinte = {
            empresaId,
            fornecedor: conta.fornecedor,
            descricao: conta.descricao,
            vencimento: maisMeses(conta.vencimento, 1),
          };
          if (!(await tx.contaPagar.findFirst({ where: seguinte }))) {
            await tx.contaPagar.create({ data: { ...seguinte, valor: conta.valor, recorrente: true } });
          }
        }
        return conta;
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
