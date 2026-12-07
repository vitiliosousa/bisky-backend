import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Fixtures, SENHA, auth, criarApp } from "./helpers.js";

let app: FastifyInstance;
let fx: Fixtures;
let token: string;

beforeAll(async () => {
  app = await criarApp();
  fx = new Fixtures(app);
  const plano = await fx.plano("Validacao", { equipa: true });
  const empresa = await fx.empresa("Validacao", plano.id);
  token = fx.token(await fx.user("validacao", empresa.id));
});

afterAll(async () => {
  await fx?.limpar();
  await app?.close();
});

const enviar = (method: "POST" | "PATCH", url: string, payload: object) =>
  app.inject({ method, url, payload, headers: auth(token) });
const mudarSenha = (payload: object) => enviar("PATCH", "/auth/change-password", payload);

describe("senhas", () => {
  it("recusa senha curta ou pedido incompleto com 400, não 500", async () => {
    expect((await mudarSenha({ senhaAtual: SENHA, novaSenha: "1234567" })).statusCode).toBe(400);
    expect((await mudarSenha({})).statusCode).toBe(400);
    expect((await mudarSenha({ senhaAtual: SENHA, novaSenha: 12345678 })).statusCode).toBe(400);
  });

  it("aceita 8 caracteres", async () => {
    const r = await mudarSenha({ senhaAtual: SENHA, novaSenha: "12345678" });
    expect(r.statusCode).toBe(200);
    // A sessão anterior terminou: os testes seguintes usam o token novo.
    token = r.json().token;
  });

  it("limita as tentativas", async () => {
    let ultimo = 0;
    for (let i = 0; i < 12; i++) ultimo = (await mudarSenha({ senhaAtual: "errada", novaSenha: "12345678" })).statusCode;
    expect(ultimo).toBe(429);
  });

  it("novo membro da equipa também precisa de 8", async () => {
    const r = await enviar("POST", "/api/equipa", {
      email: fx.email("curta"), password: "123456", nome: "X", acessos: ["pedidos"],
    });
    expect(r.statusCode).toBe(400);
    expect(r.json().error).toContain("8 caracteres");
  });
});

describe("valores negativos", () => {
  it.each([
    ["/api/ingredientes", { nome: "x", quantidadeAtual: -1, unidade: "kg", precoCompra: 1, quantidadeCompra: 1, estoqueMinimo: 0 }],
    ["/api/materiais", { nome: "x", categoria: "y", quantidade: 1, unidade: "un", precoUnitario: -5, estoqueMinimo: 0 }],
    ["/api/produtos", { nome: "x", categoria: "y", preco: -10 }],
    ["/api/produtos", { nome: "x", categoria: "y", preco: 10, receita: [{ ingredienteId: "a", quantidade: -1, unidade: "g" }] }],
  ])("recusa em %s", async (url, payload) => {
    expect((await enviar("POST", url, payload)).statusCode).toBe(400);
  });
});
