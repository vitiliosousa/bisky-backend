import "dotenv/config";
import bcrypt from "bcryptjs";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../../src/app.js";

export const SENHA = "senha-teste-123";

export async function criarApp(): Promise<FastifyInstance> {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL em falta: os testes de API precisam de uma base de dados.");
  const app = await buildApp(
    {
      DATABASE_URL: process.env.DATABASE_URL,
      JWT_SECRET: process.env.JWT_SECRET ?? "segredo-so-para-testes-0123456789",
      PORT: 0,
      HOST: "127.0.0.1",
      CORS_ORIGIN: "http://localhost:3000",
    },
    { logger: false },
  );
  await app.ready();
  return app;
}

/** Dados de teste: tudo é criado com um sufixo único e removido no fim, sem tocar em dados reais. */
export class Fixtures {
  private empresaIds: string[] = [];
  private planoIds: string[] = [];
  readonly sufixo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  private hash: Promise<string> = bcrypt.hash(SENHA, 4);

  constructor(private app: FastifyInstance) {}

  email(nome: string) {
    return `${nome}.${this.sufixo}@bisky-teste.invalid`;
  }

  async plano(nome: string, flags: { contas?: boolean; relatorios?: boolean; equipa?: boolean }) {
    const p = await this.app.prisma.plano.create({
      data: {
        nome: `TESTE ${nome} ${this.sufixo}`,
        preco: 1,
        temContasFinanceiras: flags.contas ?? false,
        temRelatoriosAvancados: flags.relatorios ?? false,
        temExportacao: flags.relatorios ?? false,
        temEquipa: flags.equipa ?? false,
      },
    });
    this.planoIds.push(p.id);
    return p;
  }

  async empresa(
    nome: string,
    planoId: string,
    opts: { estado?: "trial" | "ativa" | "suspensa" | "expirada"; diasValidade?: number } = {},
  ) {
    const e = await this.app.prisma.empresa.create({
      data: {
        nome: `TESTE ${nome} ${this.sufixo}`,
        responsavel: "Teste",
        estado: opts.estado ?? "ativa",
        dataExpiracao: new Date(Date.now() + (opts.diasValidade ?? 30) * 86_400_000),
        planoId,
      },
    });
    this.empresaIds.push(e.id);
    return e;
  }

  async user(
    nome: string,
    empresaId: string,
    opts: {
      perfil?: "administrador" | "gerente" | "funcionario" | "caixa";
      acessos?: string[];
      bloqueado?: boolean;
      mustChangePassword?: boolean;
    } = {},
  ) {
    const u = await this.app.prisma.user.create({
      data: {
        email: this.email(nome),
        passwordHash: await this.hash,
        empresaId,
        perfil: opts.perfil ?? "administrador",
        acessos: opts.acessos ?? [],
        bloqueado: opts.bloqueado ?? false,
        mustChangePassword: opts.mustChangePassword ?? false,
        profile: { create: { nome } },
      },
    });
    return u;
  }

  token(u: { id: string; email: string; empresaId: string | null; perfil: string | null }) {
    return this.app.jwt.sign({
      sub: u.id,
      email: u.email,
      empresaId: u.empresaId,
      perfil: u.perfil as never,
      isAdmin: false,
    });
  }

  async limpar() {
    await this.app.prisma.user.deleteMany({ where: { empresaId: { in: this.empresaIds } } });
    await this.app.prisma.empresa.deleteMany({ where: { id: { in: this.empresaIds } } });
    await this.app.prisma.plano.deleteMany({ where: { id: { in: this.planoIds } } });
  }
}

export const auth = (token: string) => ({ authorization: `Bearer ${token}` });
