import type { FastifyReply, FastifyRequest } from "fastify";
import { ZodError } from "zod";

export class AppError extends Error {
  constructor(
    public statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export function sendError(reply: FastifyReply, error: unknown) {
  if (error instanceof ZodError) {
    return reply.status(400).send({
      error: error.issues[0]?.message ?? "Dados inválidos.",
    });
  }
  if (error instanceof AppError) {
    return reply.status(error.statusCode).send({ error: error.message });
  }
  console.error(error);
  return reply.status(500).send({ error: "Erro interno do servidor." });
}

export async function requireUserId(request: FastifyRequest) {
  await request.jwtVerify();
  const userId = request.user.sub;
  if (!userId) throw new AppError(401, "Não autenticado.");
  return userId;
}
