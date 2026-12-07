import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Fixtures, auth, criarApp } from "./helpers.js";

let app: FastifyInstance;
let fx: Fixtures;
let token: string;
let empresaId: string;
let clienteId: string;

beforeAll(async () => {
  app = await criarApp();
  fx = new Fixtures(app);
  const plano = await fx.plano("Caixa", { contas: true });
  empresaId = (await fx.empresa("Caixa", plano.id)).id;
  token = fx.token(await fx.user("caixa", empresaId));
  clienteId = (await app.prisma.cliente.create({ data: { empresaId, nome: "Ana" } })).id;
});

afterAll(async () => {
  await fx?.limpar();
  await app?.close();
});

const enviar = (method: "POST" | "PUT", url: string, payload: object) =>
  app.inject({ method, url, payload, headers: auth(token) });

/** Movimentos criados desde a última chamada. */
async function novosMovimentos() {
  const lista = await app.prisma.movimentoCaixa.findMany({ where: { empresaId } });
  await app.prisma.movimentoCaixa.deleteMany({ where: { empresaId } });
  return lista.map((m) => ({ tipo: m.tipo, valor: m.valor, data: m.data }));
}

const pedido = (extra: object = {}) => ({
  clienteId,
  itens: [{ produtoId: "p1", quantidade: 1 }],
  dataEntrega: "2026-12-20",
  valor: 1000,
  dataPagamento: "2026-12-07",
  ...extra,
});

const conta = (extra: object = {}) => ({
  fornecedor: "Moinho",
  valor: 500,
  vencimento: "2026-12-10",
  dataPagamento: "2026-12-07",
  ...extra,
});

const entrada = (valor: number) => ({ tipo: "entrada", valor, data: "2026-12-07" });
const saida = (valor: number) => ({ tipo: "saida", valor, data: "2026-12-07" });

describe("pagamentos de pedidos no caixa", () => {
  it("o sinal, o pagamento seguinte e a correcção ficam registados", async () => {
    const { id } = (await enviar("POST", "/api/pedidos", pedido({ pago: 300 }))).json();
    expect(await novosMovimentos()).toEqual([entrada(300)]);

    await enviar("PUT", `/api/pedidos/${id}`, pedido({ pago: 1000 }));
    expect(await novosMovimentos()).toEqual([entrada(700)]);

    await enviar("PUT", `/api/pedidos/${id}`, pedido({ pago: 900 }));
    expect(await novosMovimentos()).toEqual([saida(100)]);
  });

  it("guardar sem mudar o pago, ou sem o enviar, não mexe no caixa", async () => {
    const { id } = (await enviar("POST", "/api/pedidos", pedido({ pago: 200 }))).json();
    await novosMovimentos();
    await enviar("PUT", `/api/pedidos/${id}`, pedido({ pago: 200 }));
    const r = await enviar("PUT", `/api/pedidos/${id}`, pedido({ estado: "entregue" }));
    expect(r.json().pago).toBe(200);
    expect(await novosMovimentos()).toEqual([]);
  });

  it("pedidos simultâneos com o mesmo pagamento contam uma só vez", async () => {
    const { id } = (await enviar("POST", "/api/pedidos", pedido())).json();
    const rs = await Promise.all([1, 2, 3, 4, 5].map(() => enviar("PUT", `/api/pedidos/${id}`, pedido({ pago: 400 }))));
    expect(rs.every((r) => r.statusCode === 200 || r.statusCode === 409)).toBe(true);
    expect(await novosMovimentos()).toEqual([entrada(400)]);
  });

  it("recusa valores negativos", async () => {
    expect((await enviar("POST", "/api/pedidos", pedido({ pago: -1 }))).statusCode).toBe(400);
    expect((await enviar("POST", "/api/pedidos", pedido({ valor: -1 }))).statusCode).toBe(400);
    expect(await novosMovimentos()).toEqual([]);
  });
});

describe("contas a pagar no caixa", () => {
  it("pagar regista a saída e cria a conta seguinte uma só vez; anular repõe", async () => {
    const { id } = (await enviar("POST", "/api/contas-pagar", conta({ recorrente: true }))).json();
    expect(await novosMovimentos()).toEqual([]);

    await enviar("PUT", `/api/contas-pagar/${id}`, conta({ recorrente: true, paga: true }));
    expect(await novosMovimentos()).toEqual([saida(500)]);

    await enviar("PUT", `/api/contas-pagar/${id}`, conta({ recorrente: true, paga: false }));
    expect(await novosMovimentos()).toEqual([entrada(500)]);

    await enviar("PUT", `/api/contas-pagar/${id}`, conta({ recorrente: true, paga: true }));
    const seguintes = await app.prisma.contaPagar.findMany({ where: { empresaId, vencimento: "2027-01-10" } });
    expect(seguintes).toHaveLength(1);
    await novosMovimentos();
  });

  it("conta criada já paga regista a saída", async () => {
    await enviar("POST", "/api/contas-pagar", conta({ paga: true, valor: 80 }));
    expect(await novosMovimentos()).toEqual([saida(80)]);
  });
});
