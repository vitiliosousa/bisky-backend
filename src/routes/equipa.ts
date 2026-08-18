import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { hashPassword } from "../lib/crypto.js";
import { AppError, sendError } from "../lib/http.js";
import { alterarMembroSchema, criarMembroSchema } from "../schemas/index.js";

const PERFIS_GESTAO = ["administrador", "gerente"] as const;

function podeGerirEquipa(request: FastifyRequest) {
  return (
    !!request.user.empresaId &&
    request.user.perfil !== null &&
    (PERFIS_GESTAO as readonly string[]).includes(request.user.perfil)
  );
}

async function gestorGuard(request: FastifyRequest, reply: FastifyReply) {
  if (!podeGerirEquipa(request)) {
    return reply.status(403).send({ error: "Apenas administradores e gerentes podem gerir a equipa." });
  }
}

async function requireEquipa(app: FastifyInstance, empresaId: string) {
  const empresa = await app.prisma.empresa.findUnique({ where: { id: empresaId }, include: { plano: true } });
  // Durante o trial há acesso total, independentemente do plano associado.
  const temAcesso = empresa?.estado === "trial" || empresa?.plano.temEquipa;
  if (!temAcesso) {
    throw new AppError(403, "A gestão de equipa é exclusiva do plano Bisky Pro.");
  }
}

export async function equipaRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  // Listar a equipa da própria empresa (qualquer membro autenticado pode ver)
  app.get("/api/equipa", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      await requireEquipa(app, empresaId);

      const [membros, empresa] = await Promise.all([
        app.prisma.user.findMany({
          where: { empresaId },
          include: { profile: true },
          orderBy: { createdAt: "asc" },
        }),
        app.prisma.empresa.findUnique({ where: { id: empresaId }, include: { plano: true } }),
      ]);

      return {
        membros: membros.map((u) => ({
          id: u.id,
          email: u.email,
          nome: u.profile?.nome ?? u.email,
          perfil: u.perfil,
          bloqueado: u.bloqueado,
          ultimoAcesso: u.ultimoAcesso,
          eu: u.id === request.user.sub,
        })),
        maxUtilizadores: empresa?.plano.maxUtilizadores ?? null,
      };
    } catch (error) {
      return sendError(reply, error);
    }
  });

  // Convidar (criar) um novo membro na própria empresa
  app.post("/api/equipa", { onRequest: [app.authenticate, gestorGuard] }, async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      await requireEquipa(app, empresaId);
      const body = criarMembroSchema.parse(request.body);

      const empresa = await app.prisma.empresa.findUnique({ where: { id: empresaId }, include: { plano: true } });
      if (!empresa) throw new AppError(404, "Empresa não encontrada.");

      const emailExiste = await app.prisma.user.findUnique({ where: { email: body.email.toLowerCase() } });
      if (emailExiste) throw new AppError(409, "Já existe um utilizador com este email.");

      if (empresa.plano.maxUtilizadores !== null) {
        const total = await app.prisma.user.count({ where: { empresaId } });
        if (total >= empresa.plano.maxUtilizadores) {
          throw new AppError(
            400,
            `Limite de utilizadores do plano ${empresa.plano.nome} atingido (${empresa.plano.maxUtilizadores}).`,
          );
        }
      }

      const passwordHash = await hashPassword(body.password);
      const user = await app.prisma.user.create({
        data: {
          email: body.email.toLowerCase().trim(),
          passwordHash,
          empresaId,
          perfil: body.perfil ?? "funcionario",
          profile: { create: { nome: body.nome.trim() } },
        },
        include: { profile: true },
      });

      return reply.status(201).send({
        id: user.id,
        email: user.email,
        nome: user.profile?.nome ?? user.email,
        perfil: user.perfil,
        bloqueado: user.bloqueado,
        ultimoAcesso: user.ultimoAcesso,
        eu: false,
      });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  // Alterar um membro (perfil, bloqueado, nova senha)
  app.patch<{ Params: { id: string } }>(
    "/api/equipa/:id",
    { onRequest: [app.authenticate, gestorGuard] },
    async (request, reply) => {
      try {
        const empresaId = request.user.empresaId;
        if (!empresaId) throw new AppError(403, "Sem empresa associada.");
        await requireEquipa(app, empresaId);
        if (request.params.id === request.user.sub) {
          throw new AppError(400, "Não pode alterar o seu próprio acesso por aqui — use o Perfil.");
        }

        const membro = await app.prisma.user.findFirst({ where: { id: request.params.id, empresaId } });
        if (!membro) throw new AppError(404, "Membro não encontrado.");

        const body = alterarMembroSchema.parse(request.body);
        const dadosUpdate: { perfil?: typeof body.perfil; bloqueado?: boolean; passwordHash?: string } = {};
        if (body.perfil) dadosUpdate.perfil = body.perfil;
        if (body.bloqueado !== undefined) dadosUpdate.bloqueado = body.bloqueado;
        if (body.novaSenha) dadosUpdate.passwordHash = await hashPassword(body.novaSenha);

        const updated = await app.prisma.user.update({
          where: { id: membro.id },
          data: dadosUpdate,
          include: { profile: true },
        });

        return {
          id: updated.id,
          email: updated.email,
          nome: updated.profile?.nome ?? updated.email,
          perfil: updated.perfil,
          bloqueado: updated.bloqueado,
          ultimoAcesso: updated.ultimoAcesso,
          eu: false,
        };
      } catch (error) {
        return sendError(reply, error);
      }
    },
  );

  // Remover um membro da empresa
  app.delete<{ Params: { id: string } }>(
    "/api/equipa/:id",
    { onRequest: [app.authenticate, gestorGuard] },
    async (request, reply) => {
      try {
        const empresaId = request.user.empresaId;
        if (!empresaId) throw new AppError(403, "Sem empresa associada.");
        await requireEquipa(app, empresaId);
        if (request.params.id === request.user.sub) {
          throw new AppError(400, "Não pode remover-se a si próprio.");
        }

        const membro = await app.prisma.user.findFirst({ where: { id: request.params.id, empresaId } });
        if (!membro) throw new AppError(404, "Membro não encontrado.");

        await app.prisma.user.delete({ where: { id: membro.id } });
        return reply.status(204).send();
      } catch (error) {
        return sendError(reply, error);
      }
    },
  );
}
