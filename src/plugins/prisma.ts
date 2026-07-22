import type { FastifyInstance } from "fastify";
import { prisma } from "../lib/prisma.js";

export async function registerPrisma(app: FastifyInstance) {
  app.decorate("prisma", prisma);
  app.addHook("onClose", async () => {
    await prisma.$disconnect();
  });
}

declare module "fastify" {
  interface FastifyInstance {
    prisma: typeof prisma;
  }
}
