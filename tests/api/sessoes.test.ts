import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Fixtures, SENHA, auth, criarApp } from "./helpers.js";

let app: FastifyInstance;
let fx: Fixtures;
let empresaId: string;
let adminToken: string;

beforeAll(async () => {
  app = await criarApp();
  fx = new Fixtures(app);
  const plano = await fx.plano("Sessoes", { equipa: true });
  empresaId = (await fx.empresa("Sessoes", plano.id)).id;
  adminToken = fx.token(await fx.user("dono", empresaId));
});

afterAll(async () => {
  await fx?.limpar();
  await app?.close();
});

let ip = 0;
const entrar = async (email: string, password = SENHA) => {
  const r = await app.inject({
    method: "POST", url: "/auth/login", payload: { email, password }, remoteAddress: `10.9.0.${++ip}`,
  });
  return r.json().token as string;
};
const eu = (token: string) => app.inject({ method: "GET", url: "/auth/me", headers: auth(token) });
const patch = (url: string, token: string, payload: object) =>
  app.inject({ method: "PATCH", url, payload, headers: auth(token) });

describe("mudar a senha termina as sessões antigas", () => {
  it.each(["/auth/change-password", "/auth/credentials"])("pelo próprio, em %s", async (url) => {
    const u = await fx.user(`proprio${url.slice(6, 9)}`, empresaId);
    const telemovel = await entrar(u.email);
    const outro = await entrar(u.email);

    const r = await patch(url, telemovel, { senhaAtual: SENHA, novaSenha: "outra-senha-456" });
    expect(r.statusCode).toBe(200);

    expect((await eu(outro)).statusCode).toBe(401);
    expect((await eu(telemovel)).statusCode).toBe(401);
    const novo = r.json().token as string;
    const me = await eu(novo);
    expect(me.statusCode).toBe(200);
    // O token renovado pelo /auth/me mantém a versão.
    expect((await eu(me.json().token)).statusCode).toBe(200);
    expect((await eu(await entrar(u.email, "outra-senha-456"))).statusCode).toBe(200);
  });

  it.each(["/auth/change-password", "/auth/credentials"])(
    "senha actual errada em %s dá 400 e mantém a sessão",
    async (url) => {
      const u = await fx.user(`errada${url.slice(6, 9)}`, empresaId);
      const token = await entrar(u.email);
      const r = await patch(url, token, { senhaAtual: "nao-e-esta", novaSenha: "outra-senha-456" });
      expect(r.statusCode).toBe(400);
      expect(r.json().error).toBe("Senha actual incorreta.");
      expect((await eu(token)).statusCode).toBe(200);
    },
  );

  it("redefinida por um gestor da equipa", async () => {
    const u = await fx.user("membro", empresaId, { perfil: "funcionario", acessos: ["pedidos"] });
    const antigo = await entrar(u.email);
    const r = await patch(`/api/equipa/${u.id}`, adminToken, { novaSenha: "redefinida-789" });
    expect(r.statusCode).toBe(200);
    expect((await eu(antigo)).statusCode).toBe(401);
  });

  it("redefinida pelo administrador do sistema", async () => {
    const sys = await app.prisma.user.create({
      data: { email: fx.email("sys"), passwordHash: "x", isAdmin: true },
    });
    const u = await fx.user("cliente-final", empresaId);
    const antigo = await entrar(u.email);
    const r = await patch(`/admin/empresas/${empresaId}/utilizadores/${u.id}`, fx.token(sys), { novaSenha: "redefinida-789" });
    expect(r.statusCode).toBe(200);
    expect((await eu(antigo)).statusCode).toBe(401);
    await app.prisma.user.delete({ where: { id: sys.id } });
  });

  it("tokens emitidos antes desta alteração (sem versão) continuam válidos", async () => {
    const u = await fx.user("antigo", empresaId);
    expect((await eu(fx.token(u))).statusCode).toBe(200);
  });
});
