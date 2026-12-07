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
  const plano = await fx.plano("Stock", {});
  empresaId = (await fx.empresa("Stock", plano.id)).id;
  token = fx.token(await fx.user("stock", empresaId));
  clienteId = (await app.prisma.cliente.create({ data: { empresaId, nome: "Ana" } })).id;
});

afterAll(async () => {
  // Pedidos e perdas primeiro: restringem a remoção de clientes e ingredientes.
  await app.prisma.pedido.deleteMany({ where: { empresaId } });
  await app.prisma.perda.deleteMany({ where: { empresaId } });
  await fx?.limpar();
  await app?.close();
});

const enviar = (method: "POST" | "PUT", url: string, payload: object = {}) =>
  app.inject({ method, url, payload, headers: auth(token) });

/** Farinha em kg, uma caixa, e um produto que gasta 1 kg + 1 caixa por unidade. */
async function cenario(stock: number) {
  const farinha = await app.prisma.ingrediente.create({
    data: { empresaId, nome: "Farinha", quantidadeAtual: stock, unidade: "kg", precoCompra: 100, quantidadeCompra: 1, estoqueMinimo: 0 },
  });
  const caixa = await app.prisma.material.create({
    data: { empresaId, nome: "Caixa", categoria: "Embalagem", quantidade: 20, unidade: "un", precoUnitario: 5, estoqueMinimo: 0 },
  });
  const produto = await app.prisma.produto.create({
    data: {
      empresaId, nome: "Bolo", categoria: "Bolos", preco: 500,
      receita: [{ ingredienteId: farinha.id, quantidade: 1000, unidade: "g" }],
      materiaisNecessarios: [{ materialId: caixa.id, quantidade: 1 }],
    },
  });
  return { farinha, caixa, produto };
}

const corpoPedido = (produtoId: string, extra: object = {}) => ({
  clienteId, itens: [{ produtoId, quantidade: 1 }], dataEntrega: "2026-12-20", valor: 500, ...extra,
});

const novoPedido = async (produtoId: string) =>
  (await enviar("POST", "/api/pedidos", corpoPedido(produtoId))).json().id as string;

const stockDe = async (id: string) => (await app.prisma.ingrediente.findUniqueOrThrow({ where: { id } })).quantidadeAtual;
const caixasDe = async (id: string) => (await app.prisma.material.findUniqueOrThrow({ where: { id } })).quantidade;
const consumir = (id: string) => enviar("POST", `/api/pedidos/${id}/consumir`);

describe("stock com operações simultâneas", () => {
  it("consumos de pedidos diferentes somam-se todos", async () => {
    const c = await cenario(10);
    const ids = await Promise.all([1, 2, 3, 4, 5].map(() => novoPedido(c.produto.id)));
    const rs = await Promise.all(ids.map(consumir));
    expect(rs.map((r) => r.statusCode)).toEqual([200, 200, 200, 200, 200]);
    expect(await stockDe(c.farinha.id)).toBe(5);
    expect(await caixasDe(c.caixa.id)).toBe(15);
  });

  it("o mesmo pedido só consome uma vez", async () => {
    const c = await cenario(10);
    const id = await novoPedido(c.produto.id);
    const rs = await Promise.all([1, 2, 3, 4, 5].map(() => consumir(id)));
    expect(rs.filter((r) => r.statusCode === 200)).toHaveLength(1);
    expect(await stockDe(c.farinha.id)).toBe(9);
  });

  it("nunca consome mais do que há, e o pedido recusado fica por consumir", async () => {
    const c = await cenario(2);
    const ids = await Promise.all([1, 2, 3].map(() => novoPedido(c.produto.id)));
    const rs = await Promise.all(ids.map(consumir));
    expect(rs.map((r) => r.statusCode).sort()).toEqual([200, 200, 400]);
    expect(await stockDe(c.farinha.id)).toBe(0);
    expect(await caixasDe(c.caixa.id)).toBe(18);
    expect(await app.prisma.pedido.count({ where: { id: { in: ids }, estoqueConsumido: true } })).toBe(2);
  });

  it("perdas e compras ao mesmo tempo não se anulam", async () => {
    const c = await cenario(10);
    const perda = () => enviar("POST", "/api/perdas", { ingredienteId: c.farinha.id, quantidade: 1, motivo: "caiu", data: "2026-12-07" });
    const perdaProduto = () => enviar("POST", "/api/perdas", { tipo: "produto", produtoId: c.produto.id, quantidade: 1, motivo: "queimou", data: "2026-12-07" });
    const compra = () => enviar("POST", `/api/ingredientes/${c.farinha.id}/compra`, { quantidade: 5, preco: 400 });
    const rs = await Promise.all([perda(), compra(), perdaProduto(), compra(), perda()]);
    expect(rs.every((r) => r.statusCode < 300)).toBe(true);
    expect(await stockDe(c.farinha.id)).toBe(17);
    expect(await caixasDe(c.caixa.id)).toBe(19);
  });

  it("editar o ingrediente sem enviar o stock não o altera", async () => {
    const c = await cenario(7);
    const r = await enviar("PUT", `/api/ingredientes/${c.farinha.id}`, { nome: "Farinha T55", unidade: "kg", estoqueMinimo: 2 });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ nome: "Farinha T55", quantidadeAtual: 7, precoCompra: 100 });
  });

  it("um ecrã desactualizado não desmarca o consumo", async () => {
    const c = await cenario(10);
    const id = await novoPedido(c.produto.id);
    await consumir(id);
    await enviar("PUT", `/api/pedidos/${id}`, corpoPedido(c.produto.id, { estoqueConsumido: false }));
    expect((await consumir(id)).statusCode).toBe(400);
    expect(await stockDe(c.farinha.id)).toBe(9);
  });
});
