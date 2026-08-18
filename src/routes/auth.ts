import type { FastifyInstance } from "fastify";
import { hashPassword, verifyPassword } from "../lib/crypto.js";
import { AppError, sendError } from "../lib/http.js";
import { loginSchema } from "../schemas/index.js";

type PlanoFlags = {
  nome: string;
  maxUtilizadores: number | null;
  temContasFinanceiras: boolean;
  temRelatoriosAvancados: boolean;
  temExportacao: boolean;
  temEquipa: boolean;
};

type EmpresaComPlano = {
  id: string;
  nome: string;
  estado: string;
  plano: PlanoFlags | null;
} | null;

function empresaResponse(
  empresa: {
    id: string;
    nome: string;
    estado: string;
    plano: PlanoFlags | null;
  } | null,
): EmpresaComPlano {
  if (!empresa) return null;
  // Durante o trial há acesso total, independentemente do plano associado.
  const emTrial = empresa.estado === "trial";
  return {
    id: empresa.id,
    nome: empresa.nome,
    estado: empresa.estado,
    plano: empresa.plano
      ? {
          nome: empresa.plano.nome,
          maxUtilizadores: empresa.plano.maxUtilizadores,
          temContasFinanceiras: emTrial || empresa.plano.temContasFinanceiras,
          temRelatoriosAvancados: emTrial || empresa.plano.temRelatoriosAvancados,
          temExportacao: emTrial || empresa.plano.temExportacao,
          temEquipa: emTrial || empresa.plano.temEquipa,
        }
      : null,
  };
}

export async function authRoutes(app: FastifyInstance) {
  app.post("/auth/login", async (request, reply) => {
    try {
      const body = loginSchema.parse(request.body);
      const user = await app.prisma.user.findUnique({
        where: { email: body.email.toLowerCase() },
        include: { profile: true, empresa: { include: { plano: true } } },
      });
      if (!user) throw new AppError(401, "Email ou senha incorretos.");

      const ok = await verifyPassword(body.password, user.passwordHash);
      if (!ok) throw new AppError(401, "Email ou senha incorretos.");

      if (user.bloqueado) throw new AppError(403, "Conta bloqueada. Contacte o administrador.");

      if (!user.isAdmin) {
        if (!user.empresa) throw new AppError(403, "Empresa não encontrada. Contacte o suporte.");
        if (user.empresa.estado === "suspensa") throw new AppError(403, "Empresa suspensa. Contacte o suporte.");
        if (user.empresa.estado === "expirada") throw new AppError(403, "Subscrição expirada. Contacte o suporte para renovação.");
      }

      // Actualiza último acesso
      await app.prisma.user.update({
        where: { id: user.id },
        data: { ultimoAcesso: new Date() },
      });

      const token = await reply.jwtSign({
        sub: user.id,
        email: user.email,
        empresaId: user.empresaId ?? null,
        perfil: user.perfil ?? null,
        isAdmin: user.isAdmin,
      });

      return {
        token,
        user: {
          id: user.id,
          email: user.email,
          empresaId: user.empresaId,
          perfil: user.perfil,
          isAdmin: user.isAdmin,
          bloqueado: user.bloqueado,
          empresa: empresaResponse(user.empresa),
          profile: user.profile,
        },
      };
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.get("/auth/me", { onRequest: [app.authenticate] }, async (request, reply) => {
    try {
      const user = await app.prisma.user.findUnique({
        where: { id: request.user.sub },
        include: { profile: true, empresa: { include: { plano: true } } },
      });
      if (!user) throw new AppError(404, "Utilizador não encontrado.");
      if (!user.isAdmin && user.empresa) {
        if (user.empresa.estado === "suspensa") throw new AppError(403, "Empresa suspensa. Contacte o suporte.");
        if (user.empresa.estado === "expirada") throw new AppError(403, "Subscrição expirada. Contacte o suporte para renovação.");
      }
      return {
        id: user.id,
        email: user.email,
        empresaId: user.empresaId,
        perfil: user.perfil,
        isAdmin: user.isAdmin,
        bloqueado: user.bloqueado,
        empresa: user.empresa
          ? { id: user.empresa.id, nome: user.empresa.nome, estado: user.empresa.estado, plano: user.empresa.plano?.nome }
          : null,
        profile: user.profile,
      };
    } catch (error) {
      return sendError(reply, error);
    }
  });

  // Rota interna: alterar a própria senha
  app.patch("/auth/change-password", { onRequest: [app.authenticate] }, async (request, reply) => {
    try {
      const { senhaAtual, novaSenha } = request.body as { senhaAtual: string; novaSenha: string };
      const user = await app.prisma.user.findUnique({ where: { id: request.user.sub } });
      if (!user) throw new AppError(404, "Utilizador não encontrado.");

      const ok = await verifyPassword(senhaAtual, user.passwordHash);
      if (!ok) throw new AppError(401, "Senha actual incorreta.");
      if (novaSenha.length < 6) throw new AppError(400, "A nova senha deve ter pelo menos 6 caracteres.");

      await app.prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: await hashPassword(novaSenha) },
      });
      return { ok: true };
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
