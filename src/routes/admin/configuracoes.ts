import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { sendError } from "../../lib/http.js";

const configSchema = z.object({
  nomeSistema: z.string().min(1).optional(),
  emailSuporte: z.string().email().optional(),
  diasAviso: z.number().int().min(1).max(60).optional(),
});

export async function adminConfiguracoesRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.adminGuard);

  app.get("/admin/configuracoes", async (request, reply) => {
    try {
      let config = await app.prisma.configuracaoSistema.findFirst();
      if (!config) {
        config = await app.prisma.configuracaoSistema.create({ data: {} });
      }
      return config;
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.patch("/admin/configuracoes", async (request, reply) => {
    try {
      const body = configSchema.parse(request.body);
      let config = await app.prisma.configuracaoSistema.findFirst();
      if (!config) {
        config = await app.prisma.configuracaoSistema.create({ data: {} });
      }
      return app.prisma.configuracaoSistema.update({ where: { id: config.id }, data: body });
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
