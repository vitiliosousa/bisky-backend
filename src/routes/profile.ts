import type { FastifyInstance } from "fastify";
import { AppError, sendError } from "../lib/http.js";
import { profileSchema } from "../schemas/index.js";

export async function profileRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.get("/api/profile", async (request, reply) => {
    try {
      const profile = await app.prisma.profile.findUnique({ where: { userId: request.user.sub } });
      if (!profile) throw new AppError(404, "Perfil não encontrado.");
      const empresa = request.user.empresaId
        ? await app.prisma.empresa.findUnique({ where: { id: request.user.empresaId }, select: { nome: true } })
        : null;
      return { ...profile, negocio: empresa?.nome ?? "" };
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
          bio: body.bio?.trim() ?? "",
          papel: body.papel?.trim() ?? "",
          ...(body.valorHora !== undefined ? { valorHora: body.valorHora } : {}),
          ...(body.taxaCustoIndireto !== undefined ? { taxaCustoIndireto: body.taxaCustoIndireto } : {}),
        },
      });

      let negocio = "";
      if (request.user.empresaId) {
        const empresa = body.negocio?.trim()
          ? await app.prisma.empresa.update({
              where: { id: request.user.empresaId },
              data: { nome: body.negocio.trim() },
              select: { nome: true },
            })
          : await app.prisma.empresa.findUnique({ where: { id: request.user.empresaId }, select: { nome: true } });
        negocio = empresa?.nome ?? "";
      }

      return { ...profile, negocio };
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
