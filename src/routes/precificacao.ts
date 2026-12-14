import type { FastifyInstance } from "fastify";
import { AppError, sendError } from "../lib/http.js";
import { precificacaoSchema } from "../schemas/index.js";

/** Dados mensais da confeitaria para a calculadora de preço (iguais para toda a equipa). */
export async function precificacaoRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);
  app.addHook("onRequest", app.acesso("produtos"));

  app.put("/api/precificacao", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      const body = precificacaoSchema.parse(request.body);
      return await app.prisma.empresa.update({
        where: { id: empresaId },
        data: body,
        select: { ganhoMensal: true, despesasMensais: true, horasMensais: true },
      });
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
