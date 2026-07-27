import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: {
      sub: string;
      email: string;
      empresaId: string | null;
      perfil: "administrador" | "gerente" | "funcionario" | "caixa" | null;
      isAdmin: boolean;
    };
    user: {
      sub: string;
      email: string;
      empresaId: string | null;
      perfil: "administrador" | "gerente" | "funcionario" | "caixa" | null;
      isAdmin: boolean;
    };
  }
}

declare module "fastify" {
  interface FastifyInstance {
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    adminGuard:   (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

export function registerAuth(app: FastifyInstance) {
  app.decorate("authenticate", async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      await request.jwtVerify();
    } catch {
      return reply.status(401).send({ error: "Não autenticado." });
    }
  });

  app.decorate("adminGuard", async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      await request.jwtVerify();
    } catch {
      return reply.status(401).send({ error: "Não autenticado." });
    }
    if (!request.user.isAdmin) {
      return reply.status(403).send({ error: "Acesso reservado a administradores do sistema." });
    }
  });
}
