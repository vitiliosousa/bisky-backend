import type { FastifyInstance } from "fastify";
import { sendError } from "../../lib/http.js";

export async function adminAuditoriaRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.adminGuard);

  app.get("/admin/auditoria", async (request, reply) => {
    try {
      const { q, empresaId, tipo } = request.query as { q?: string; empresaId?: string; tipo?: string };
      const logs = await app.prisma.auditoriaAdmin.findMany({
        where: {
          ...(empresaId ? { empresaId } : {}),
          ...(tipo ? { tipo: tipo as any } : {}),
          ...(q ? {
            OR: [
              { descricao: { contains: q, mode: "insensitive" } },
              { empresa: { nome: { contains: q, mode: "insensitive" } } },
            ],
          } : {}),
        },
        include: { empresa: { select: { id: true, nome: true } } },
        orderBy: { dataHora: "desc" },
        take: 200,
      });
      return logs;
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
