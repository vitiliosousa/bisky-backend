import type { FastifyInstance } from "fastify";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { AppError, sendError } from "../../lib/http.js";

const criarUtilizadorSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  nome: z.string().min(1),
  perfil: z.enum(["administrador", "gerente", "funcionario", "caixa"]).optional(),
});

const alterarUtilizadorSchema = z.object({
  bloqueado: z.boolean().optional(),
  perfil: z.enum(["administrador", "gerente", "funcionario", "caixa"]).optional(),
  novaSenha: z.string().min(6).optional(),
});

export async function adminUtilizadoresRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.adminGuard);

  // Listar todos os utilizadores da plataforma
  app.get("/admin/utilizadores", async (request, reply) => {
    try {
      const { q, bloqueado } = request.query as { q?: string; bloqueado?: string };
      const users = await app.prisma.user.findMany({
        where: {
          isAdmin: false,
          ...(q ? {
            OR: [
              { email: { contains: q, mode: "insensitive" } },
              { profile: { nome: { contains: q, mode: "insensitive" } } },
            ],
          } : {}),
          ...(bloqueado === "true" ? { bloqueado: true } : {}),
        },
        include: {
          profile: true,
          empresa: { select: { id: true, nome: true, estado: true } },
        },
        orderBy: { createdAt: "desc" },
      });
      return users;
    } catch (error) {
      return sendError(reply, error);
    }
  });

  // Criar utilizador numa empresa
  app.post<{ Params: { empresaId: string } }>("/admin/empresas/:empresaId/utilizadores", async (request, reply) => {
    try {
      const body = criarUtilizadorSchema.parse(request.body);
      const empresa = await app.prisma.empresa.findUnique({
        where: { id: request.params.empresaId },
        include: { plano: true },
      });
      if (!empresa) throw new AppError(404, "Empresa não encontrada.");

      const emailExiste = await app.prisma.user.findUnique({ where: { email: body.email.toLowerCase() } });
      if (emailExiste) throw new AppError(409, "Já existe um utilizador com este email.");

      // Verificar limite do plano
      if (empresa.plano.maxUtilizadores !== null) {
        const total = await app.prisma.user.count({ where: { empresaId: empresa.id } });
        if (total >= empresa.plano.maxUtilizadores) {
          throw new AppError(400, `Limite de utilizadores atingido (${empresa.plano.maxUtilizadores} no plano ${empresa.plano.nome}).`);
        }
      }

      const passwordHash = await bcrypt.hash(body.password, 12);
      const user = await app.prisma.$transaction(async (tx) => {
        const u = await tx.user.create({
          data: {
            email: body.email.toLowerCase().trim(),
            passwordHash,
            empresaId: empresa.id,
            perfil: body.perfil ?? "funcionario",
            profile: { create: { nome: body.nome.trim() } },
          },
          include: { profile: true },
        });
        await tx.auditoriaAdmin.create({
          data: {
            tipo: "utilizador_criado",
            descricao: `Utilizador "${u.profile?.nome}" (${u.email}) criado na empresa "${empresa.nome}".`,
            empresaId: empresa.id,
            adminId: request.user.sub,
          },
        });
        return u;
      });
      return reply.status(201).send(user);
    } catch (error) {
      return sendError(reply, error);
    }
  });

  // Alterar utilizador (bloquear/desbloquear, mudar perfil, reset de senha)
  app.patch<{ Params: { empresaId: string; uid: string } }>("/admin/empresas/:empresaId/utilizadores/:uid", async (request, reply) => {
    try {
      const body = alterarUtilizadorSchema.parse(request.body);
      const user = await app.prisma.user.findFirst({
        where: { id: request.params.uid, empresaId: request.params.empresaId },
        include: { profile: true, empresa: true },
      });
      if (!user) throw new AppError(404, "Utilizador não encontrado.");

      const dadosUpdate: Record<string, unknown> = {};
      if (body.bloqueado !== undefined) dadosUpdate.bloqueado = body.bloqueado;
      if (body.perfil) dadosUpdate.perfil = body.perfil;
      if (body.novaSenha) dadosUpdate.passwordHash = await bcrypt.hash(body.novaSenha, 12);

      const updated = await app.prisma.$transaction(async (tx) => {
        const u = await tx.user.update({ where: { id: user.id }, data: dadosUpdate, include: { profile: true } });

        if (body.bloqueado === true && !user.bloqueado) {
          await tx.auditoriaAdmin.create({
            data: { tipo: "utilizador_bloqueado", descricao: `Utilizador "${user.profile?.nome}" (${user.email}) bloqueado.`, empresaId: user.empresaId!, adminId: request.user.sub },
          });
        } else if (body.bloqueado === false && user.bloqueado) {
          await tx.auditoriaAdmin.create({
            data: { tipo: "utilizador_desbloqueado", descricao: `Utilizador "${user.profile?.nome}" (${user.email}) desbloqueado.`, empresaId: user.empresaId!, adminId: request.user.sub },
          });
        } else if (body.novaSenha) {
          await tx.auditoriaAdmin.create({
            data: { tipo: "senha_redefinida", descricao: `Senha de "${user.profile?.nome}" (${user.email}) redefinida.`, empresaId: user.empresaId!, adminId: request.user.sub },
          });
        }

        return u;
      });
      return updated;
    } catch (error) {
      return sendError(reply, error);
    }
  });

  // Apagar utilizador
  app.delete<{ Params: { empresaId: string; uid: string } }>("/admin/empresas/:empresaId/utilizadores/:uid", async (request, reply) => {
    try {
      const user = await app.prisma.user.findFirst({ where: { id: request.params.uid, empresaId: request.params.empresaId } });
      if (!user) throw new AppError(404, "Utilizador não encontrado.");
      await app.prisma.user.delete({ where: { id: user.id } });
      return reply.status(204).send();
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
