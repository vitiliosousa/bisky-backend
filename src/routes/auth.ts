import type { FastifyInstance } from "fastify";
import { hashPassword, verifyPassword } from "../lib/crypto.js";
import { AppError, sendError } from "../lib/http.js";
import { loginSchema, registerSchema } from "../schemas/index.js";

export async function authRoutes(app: FastifyInstance) {
  app.post("/auth/register", async (request, reply) => {
    try {
      const body = registerSchema.parse(request.body);
      const exists = await app.prisma.user.findUnique({
        where: { email: body.email.toLowerCase() },
      });
      if (exists) throw new AppError(409, "Email já registado.");

      const passwordHash = await hashPassword(body.password);
      const user = await app.prisma.user.create({
        data: {
          email: body.email.toLowerCase(),
          passwordHash,
          profile: {
            create: {
              nome: body.nome?.trim() || body.email.split("@")[0],
            },
          },
        },
        include: { profile: true },
      });

      const token = await reply.jwtSign({
        sub: user.id,
        email: user.email,
      });

      return reply.status(201).send({
        token,
        user: {
          id: user.id,
          email: user.email,
          profile: user.profile,
        },
      });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/auth/login", async (request, reply) => {
    try {
      const body = loginSchema.parse(request.body);
      const user = await app.prisma.user.findUnique({
        where: { email: body.email.toLowerCase() },
        include: { profile: true },
      });
      if (!user) throw new AppError(401, "Email ou senha incorretos.");

      const ok = await verifyPassword(body.password, user.passwordHash);
      if (!ok) throw new AppError(401, "Email ou senha incorretos.");

      const token = await reply.jwtSign({
        sub: user.id,
        email: user.email,
      });

      return {
        token,
        user: {
          id: user.id,
          email: user.email,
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
        include: { profile: true },
      });
      if (!user) throw new AppError(404, "Utilizador não encontrado.");
      return {
        id: user.id,
        email: user.email,
        profile: user.profile,
      };
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
