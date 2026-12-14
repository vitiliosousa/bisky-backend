import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Fixtures, auth, criarApp } from "./helpers.js";

let app: FastifyInstance;
let fx: Fixtures;
let dono: string;
let colega: string;
let soPedidos: string;
let outraEmpresa: string;

beforeAll(async () => {
  app = await criarApp();
  fx = new Fixtures(app);
  const plano = await fx.plano("Preco", {});
  const a = (await fx.empresa("Preco A", plano.id)).id;
  const b = (await fx.empresa("Preco B", plano.id)).id;
  dono = fx.token(await fx.user("dono-preco", a));
  colega = fx.token(await fx.user("colega", a, { perfil: "funcionario", acessos: ["produtos"] }));
  soPedidos = fx.token(await fx.user("pedidos", a, { perfil: "funcionario", acessos: ["pedidos"] }));
  outraEmpresa = fx.token(await fx.user("outra", b));
});

afterAll(async () => {
  await fx?.limpar();
  await app?.close();
});

const dados = { ganhoMensal: 12000, despesasMensais: 4000, horasMensais: 160 };
const guardar = (token: string, payload: object) =>
  app.inject({ method: "PUT", url: "/api/precificacao", payload, headers: auth(token) });
const ler = async (token: string) =>
  (await app.inject({ method: "GET", url: "/api/bootstrap", headers: auth(token) })).json().precificacao;

describe("dados da calculadora de preço", () => {
  it("são da confeitaria: a equipa vê o mesmo, outra empresa não", async () => {
    expect((await guardar(dono, dados)).json()).toEqual(dados);
    expect(await ler(colega)).toEqual(dados);
    expect(await ler(outraEmpresa)).toEqual({ ganhoMensal: 0, despesasMensais: 0, horasMensais: 0 });
  });

  it("quem não gere produtos não vê nem altera", async () => {
    expect(await ler(soPedidos)).toBeNull();
    expect((await guardar(soPedidos, dados)).statusCode).toBe(403);
  });

  it("recusa zero horas e valores negativos", async () => {
    expect((await guardar(dono, { ...dados, horasMensais: 0 })).statusCode).toBe(400);
    expect((await guardar(dono, { ...dados, ganhoMensal: -1 })).statusCode).toBe(400);
  });
});
