import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { acessosEfetivos, podeAceder, type Recurso } from "../lib/acessos.js";

type Perfil = "administrador" | "gerente" | "funcionario" | "caixa" | null;

declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: {
      /** Versão de sessão; ausente nos tokens antigos (equivale a 0). */
      v?: number;
      sub: string;
      email: string;
      empresaId: string | null;
      perfil: Perfil;
      isAdmin: boolean;
    };
    user: {
      v?: number;
      sub: string;
      email: string;
      empresaId: string | null;
      perfil: Perfil;
      isAdmin: boolean;
    };
  }
}

declare module "fastify" {
  interface FastifyInstance {
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    adminGuard: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    /** Exige acesso (leitura ou escrita, conforme o método HTTP) ao recurso. */
    acesso: (recurso: Recurso) => (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
  interface FastifyRequest {
    /** Módulos efectivos do utilizador autenticado (já considera o plano). */
    acessos: string[];
  }
}

/** Rotas permitidas enquanto o utilizador ainda tem de trocar as credenciais iniciais. */
const ROTAS_PRIMEIRO_ACESSO = ["/auth/me", "/auth/credentials", "/auth/change-password"];

/**
 * Valida o token e o estado actual do utilizador na base de dados, para que
 * bloqueios, suspensões, expiração e mudanças de perfil/acessos tenham efeito
 * imediato — mesmo com um token de longa duração.
 */
async function carregarSessao(app: FastifyInstance, request: FastifyRequest, reply: FastifyReply) {
  try {
    await request.jwtVerify();
  } catch {
    return reply.status(401).send({ error: "Não autenticado." });
  }

  const user = await app.prisma.user.findUnique({
    where: { id: request.user.sub },
    select: {
      email: true,
      isAdmin: true,
      perfil: true,
      acessos: true,
      bloqueado: true,
      tokenVersion: true,
      mustChangePassword: true,
      empresaId: true,
      empresa: {
        select: {
          id: true,
          estado: true,
          dataExpiracao: true,
          plano: {
            select: { temContasFinanceiras: true, temRelatoriosAvancados: true, temEquipa: true },
          },
        },
      },
    },
  });

  if (!user) return reply.status(401).send({ error: "Sessão inválida. Entre novamente." });
  if ((request.user.v ?? 0) !== user.tokenVersion) {
    return reply.status(401).send({ error: "A senha foi alterada. Entre novamente." });
  }
  if (user.bloqueado) return reply.status(401).send({ error: "Conta bloqueada. Contacte o administrador." });

  let empresa = user.empresa;
  if (!user.isAdmin) {
    if (!empresa) return reply.status(401).send({ error: "Empresa não encontrada. Contacte o suporte." });

    if ((empresa.estado === "ativa" || empresa.estado === "trial") && empresa.dataExpiracao < new Date()) {
      await app.prisma.$transaction([
        app.prisma.empresa.update({ where: { id: empresa.id }, data: { estado: "expirada" } }),
        app.prisma.auditoriaAdmin.create({
          data: {
            tipo: "empresa_expirada",
            descricao: "Subscrição expirada automaticamente (data de validade ultrapassada).",
            empresaId: empresa.id,
          },
        }),
      ]);
      empresa = { ...empresa, estado: "expirada" };
    }
    if (empresa.estado === "suspensa") {
      return reply.status(401).send({ error: "Empresa suspensa. Contacte o suporte." });
    }
    if (empresa.estado === "expirada") {
      return reply.status(401).send({ error: "Subscrição expirada. Contacte o suporte para renovação." });
    }
  }

  if (user.mustChangePassword && !ROTAS_PRIMEIRO_ACESSO.some((r) => request.url.startsWith(r))) {
    return reply
      .status(403)
      .send({ error: "Tem de alterar as credenciais iniciais antes de continuar.", code: "MUST_CHANGE_PASSWORD" });
  }

  // O estado da base de dados prevalece sobre o que está no token.
  request.user = {
    ...request.user,
    email: user.email,
    empresaId: user.empresaId,
    perfil: user.perfil,
    isAdmin: user.isAdmin,
  };
  request.acessos = acessosEfetivos(user, empresa);
}

export function registerAuth(app: FastifyInstance) {
  app.decorateRequest("acessos", null as unknown as string[]);

  app.decorate("authenticate", async (request: FastifyRequest, reply: FastifyReply) => {
    return carregarSessao(app, request, reply);
  });

  app.decorate("adminGuard", async (request: FastifyRequest, reply: FastifyReply) => {
    const resposta = await carregarSessao(app, request, reply);
    if (resposta) return resposta;
    if (!request.user.isAdmin) {
      return reply.status(403).send({ error: "Acesso reservado a administradores do sistema." });
    }
  });

  app.decorate("acesso", (recurso: Recurso) => {
    return async (request: FastifyRequest, reply: FastifyReply) => {
      const escrita = !["GET", "HEAD", "OPTIONS"].includes(request.method);
      if (!podeAceder(request.acessos ?? [], recurso, escrita)) {
        return reply.status(403).send({ error: "Não tem acesso a esta área." });
      }
    };
  });
}
