import type { FastifyInstance } from "fastify";
import { acessosEfetivos } from "../lib/acessos.js";
import { hashPassword, verifyPassword } from "../lib/crypto.js";
import { AppError, sendError } from "../lib/http.js";
import { alterarSenhaSchema, credenciaisSchema, loginSchema } from "../schemas/index.js";

type PlanoFlags = {
  nome: string;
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
          temContasFinanceiras: emTrial || empresa.plano.temContasFinanceiras,
          temRelatoriosAvancados: emTrial || empresa.plano.temRelatoriosAvancados,
          temExportacao: emTrial || empresa.plano.temExportacao,
          temEquipa: emTrial || empresa.plano.temEquipa,
        }
      : null,
  };
}

export async function authRoutes(app: FastifyInstance) {
  app.post(
    "/auth/login",
    // Protecção contra força bruta: poucas tentativas por IP numa janela longa.
    { config: { rateLimit: { max: 10, timeWindow: "15 minutes" } } },
    async (request, reply) => {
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
        v: user.tokenVersion,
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
          mustChangePassword: user.mustChangePassword,
          acessos: acessosEfetivos(user, user.empresa),
          empresa: empresaResponse(user.empresa),
          profile: user.profile,
        },
      };
    } catch (error) {
      return sendError(reply, error);
    }
    },
  );

  app.get("/auth/me", { onRequest: [app.authenticate] }, async (request, reply) => {
    try {
      const user = await app.prisma.user.findUnique({
        where: { id: request.user.sub },
        include: { profile: true, empresa: { include: { plano: true } } },
      });
      if (!user) throw new AppError(404, "Utilizador não encontrado.");

      // Renova o token a cada abertura da app: quem usa o Bisky diariamente
      // nunca precisa de voltar a fazer login (sessão deslizante).
      const token = await reply.jwtSign({
        v: request.user.v ?? 0,
        sub: user.id,
        email: user.email,
        empresaId: user.empresaId ?? null,
        perfil: user.perfil ?? null,
        isAdmin: user.isAdmin,
      });

      return {
        token,
        id: user.id,
        email: user.email,
        empresaId: user.empresaId,
        perfil: user.perfil,
        isAdmin: user.isAdmin,
        bloqueado: user.bloqueado,
        mustChangePassword: user.mustChangePassword,
        acessos: request.acessos,
        empresa: empresaResponse(user.empresa),
        profile: user.profile,
      };
    } catch (error) {
      return sendError(reply, error);
    }
  });

  // Troca de credenciais (obrigatória no primeiro acesso do admin criado com a senha por omissão)
  app.patch(
    "/auth/credentials",
    { onRequest: [app.authenticate], config: { rateLimit: { max: 10, timeWindow: "15 minutes" } } },
    async (request, reply) => {
      try {
        const body = credenciaisSchema.parse(request.body);
        const user = await app.prisma.user.findUnique({ where: { id: request.user.sub } });
        if (!user) throw new AppError(404, "Utilizador não encontrado.");

        const ok = await verifyPassword(body.senhaAtual, user.passwordHash);
        // 400 e não 401: a sessão é válida, e a app termina a sessão ao receber 401.
        if (!ok) throw new AppError(400, "Senha actual incorreta.");
        if (body.novaSenha === body.senhaAtual) throw new AppError(400, "A nova senha tem de ser diferente da actual.");

        const novoEmail = body.novoEmail?.toLowerCase().trim();
        if (novoEmail && novoEmail !== user.email) {
          const existe = await app.prisma.user.findUnique({ where: { email: novoEmail } });
          if (existe) throw new AppError(409, "Já existe um utilizador com este email.");
        }

        const atualizado = await app.prisma.user.update({
          where: { id: user.id },
          data: {
            passwordHash: await hashPassword(body.novaSenha),
            mustChangePassword: false,
            tokenVersion: { increment: 1 },
            ...(novoEmail ? { email: novoEmail } : {}),
          },
        });

        const token = await reply.jwtSign({
          v: atualizado.tokenVersion,
          sub: atualizado.id,
          email: atualizado.email,
          empresaId: atualizado.empresaId ?? null,
          perfil: atualizado.perfil ?? null,
          isAdmin: atualizado.isAdmin,
        });
        return { ok: true, token };
      } catch (error) {
        return sendError(reply, error);
      }
    },
  );

  // Rota interna: alterar a própria senha
  app.patch(
    "/auth/change-password",
    { onRequest: [app.authenticate], config: { rateLimit: { max: 10, timeWindow: "15 minutes" } } },
    async (request, reply) => {
    try {
      const { senhaAtual, novaSenha } = alterarSenhaSchema.parse(request.body);
      const user = await app.prisma.user.findUnique({ where: { id: request.user.sub } });
      if (!user) throw new AppError(404, "Utilizador não encontrado.");

      const ok = await verifyPassword(senhaAtual, user.passwordHash);
      // 400 e não 401: a sessão é válida, e a app termina a sessão ao receber 401.
      if (!ok) throw new AppError(400, "Senha actual incorreta.");

      const atualizado = await app.prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash: await hashPassword(novaSenha),
          mustChangePassword: false,
          tokenVersion: { increment: 1 },
        },
      });
      // As outras sessões terminam; esta recebe um token novo.
      const token = await reply.jwtSign({
        v: atualizado.tokenVersion,
        sub: atualizado.id,
        email: atualizado.email,
        empresaId: atualizado.empresaId ?? null,
        perfil: atualizado.perfil ?? null,
        isAdmin: atualizado.isAdmin,
      });
      return { ok: true, token };
    } catch (error) {
      return sendError(reply, error);
    }
    },
  );
}
