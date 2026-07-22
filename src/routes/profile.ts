import type { FastifyInstance } from "fastify";
import { AppError, sendError } from "../lib/http.js";
import { profileSchema } from "../schemas/index.js";

export async function profileRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.get("/api/profile", async (request, reply) => {
    try {
      const profile = await app.prisma.profile.findUnique({
        where: { userId: request.user.sub },
      });
      if (!profile) throw new AppError(404, "Perfil não encontrado.");
      return profile;
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.patch("/api/profile", async (request, reply) => {
    try {
      const body = profileSchema.parse(request.body);
      const profile = await app.prisma.profile.update({
        where: { userId: request.user.sub },
        data: {
          nome: body.nome.trim(),
          telefone: body.telefone?.trim() ?? "",
          endereco: body.endereco?.trim() ?? "",
          negocio: body.negocio?.trim() ?? "",
          papel: body.papel?.trim() ?? "Confeiteira",
          bio: body.bio?.trim() ?? "",
        },
      });
      return profile;
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
