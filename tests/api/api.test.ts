import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Fixtures, SENHA, auth, criarApp } from "./helpers.js";

let app: FastifyInstance;
let fx: Fixtures;

type U = Awaited<ReturnType<Fixtures["user"]>>;
let adminStart: U; // empresa no plano Start
let adminBiz: U; // empresa no plano Business
let adminBizToken: string;
let adminStartToken: string;
let funcionario: U; // só "pedidos", na empresa Business
let funcToken: string;
let primeiroAcesso: U;
let bloqueado: U;
let suspenso: U;
let expirado: U;
let empresaExpiradaId: string;
let empresaBizId: string;

beforeAll(async () => {
  app = await criarApp();
  fx = new Fixtures(app);

  const start = await fx.plano("Start", {});
  const biz = await fx.plano("Business", { contas: true, relatorios: true, equipa: true });

  const empStart = await fx.empresa("Start", start.id);
  const empBiz = await fx.empresa("Business", biz.id);
  empresaBizId = empBiz.id;
  const empSusp = await fx.empresa("Suspensa", start.id, { estado: "suspensa" });
  const empExp = await fx.empresa("Expirada", start.id, { estado: "ativa", diasValidade: -1 });
  empresaExpiradaId = empExp.id;

  adminStart = await fx.user("admin-start", empStart.id);
  adminBiz = await fx.user("admin-biz", empBiz.id);
  funcionario = await fx.user("func", empBiz.id, { perfil: "funcionario", acessos: ["pedidos"] });
  primeiroAcesso = await fx.user("novo", empStart.id, { mustChangePassword: true });
  bloqueado = await fx.user("bloqueado", empStart.id, { perfil: "funcionario", acessos: ["pedidos"], bloqueado: true });
  suspenso = await fx.user("suspenso", empSusp.id);
  expirado = await fx.user("expirado", empExp.id);

  adminStartToken = fx.token(adminStart);
  adminBizToken = fx.token(adminBiz);
  funcToken = fx.token(funcionario);
});

afterAll(async () => {
  await fx?.limpar();
  await app?.close();
});

const login = (email: string, password: string, ip = "10.0.0.1") =>
  app.inject({ method: "POST", url: "/auth/login", payload: { email, password }, remoteAddress: ip });

describe("autenticação", () => {
  it("health responde", async () => {
    const r = await app.inject({ method: "GET", url: "/health" });
    expect(r.statusCode).toBe(200);
  });

  it("login com credenciais certas devolve token e acessos", async () => {
    const r = await login(adminBiz.email, SENHA);
    expect(r.statusCode).toBe(200);
    const body = r.json();
    expect(body.token).toBeTruthy();
    expect(body.user.acessos).toContain("equipa");
    expect(body.user.mustChangePassword).toBe(false);
  });

  it("senha errada e email inexistente dão a mesma resposta 401", async () => {
    const a = await login(adminBiz.email, "errada-errada");
    const b = await login("nao-existe@bisky-teste.invalid", SENHA);
    expect(a.statusCode).toBe(401);
    expect(b.statusCode).toBe(401);
    expect(a.json().error).toBe(b.json().error);
  });

  it("conta bloqueada não entra", async () => {
    expect((await login(bloqueado.email, SENHA)).statusCode).toBe(403);
  });

  it("empresa suspensa ou expirada não entra", async () => {
    expect((await login(suspenso.email, SENHA)).statusCode).toBe(403);
    // A expiração por data só é aplicada nas rotas autenticadas; o estado explícito bloqueia no login.
  });

  it("protecção contra força bruta: depois de 10 tentativas devolve 429", async () => {
    const ip = "10.9.9.9";
    const codigos: number[] = [];
    for (let i = 0; i < 12; i++) codigos.push((await login(adminBiz.email, "errada-errada", ip)).statusCode);
    expect(codigos.slice(0, 10).every((c) => c === 401)).toBe(true);
    expect(codigos.slice(10)).toEqual([429, 429]);
    // Outro IP não é afectado.
    expect((await login(adminBiz.email, SENHA, "10.9.9.10")).statusCode).toBe(200);
  });

  it("rotas protegidas exigem token", async () => {
    expect((await app.inject({ method: "GET", url: "/api/produtos" })).statusCode).toBe(401);
    expect(
      (await app.inject({ method: "GET", url: "/api/produtos", headers: auth("token-invalido") })).statusCode,
    ).toBe(401);
  });

  it("/auth/me devolve um token renovado (sessão deslizante)", async () => {
    const r = await app.inject({ method: "GET", url: "/auth/me", headers: auth(adminBizToken) });
    expect(r.statusCode).toBe(200);
    expect(r.json().token).toBeTruthy();
    expect(r.json().email).toBe(adminBiz.email);
  });
});

describe("estado da conta é validado em cada pedido", () => {
  it("utilizador bloqueado depois do login perde o acesso logo", async () => {
    const u = await fx.user("vai-bloquear", adminStart.empresaId!, { perfil: "funcionario", acessos: ["pedidos"] });
    const t = fx.token(u);
    expect((await app.inject({ method: "GET", url: "/api/clientes", headers: auth(t) })).statusCode).toBe(200);
    await app.prisma.user.update({ where: { id: u.id }, data: { bloqueado: true } });
    expect((await app.inject({ method: "GET", url: "/api/clientes", headers: auth(t) })).statusCode).toBe(401);
  });

  it("empresa suspensa perde o acesso", async () => {
    const r = await app.inject({ method: "GET", url: "/api/clientes", headers: auth(fx.token(suspenso)) });
    expect(r.statusCode).toBe(401);
  });

  it("empresa com validade ultrapassada é marcada como expirada e perde o acesso", async () => {
    const r = await app.inject({ method: "GET", url: "/api/clientes", headers: auth(fx.token(expirado)) });
    expect(r.statusCode).toBe(401);
    const e = await app.prisma.empresa.findUnique({ where: { id: empresaExpiradaId } });
    expect(e?.estado).toBe("expirada");
  });
});

describe("primeiro acesso (troca obrigatória de credenciais)", () => {
  it("bloqueia a API até trocar a senha, mas deixa /auth/me", async () => {
    const t = fx.token(primeiroAcesso);
    const bloq = await app.inject({ method: "GET", url: "/api/produtos", headers: auth(t) });
    expect(bloq.statusCode).toBe(403);
    expect(bloq.json().code).toBe("MUST_CHANGE_PASSWORD");

    const me = await app.inject({ method: "GET", url: "/auth/me", headers: auth(t) });
    expect(me.statusCode).toBe(200);
    expect(me.json().mustChangePassword).toBe(true);
  });

  it("recusa senha curta, senha igual à actual e senha actual errada", async () => {
    const t = fx.token(primeiroAcesso);
    const patch = (payload: object) =>
      app.inject({ method: "PATCH", url: "/auth/credentials", headers: auth(t), payload });
    expect((await patch({ senhaAtual: SENHA, novaSenha: "curta" })).statusCode).toBe(400);
    expect((await patch({ senhaAtual: SENHA, novaSenha: SENHA })).statusCode).toBe(400);
    expect((await patch({ senhaAtual: "outra-senha-x", novaSenha: "nova-senha-123" })).statusCode).toBe(400);
  });

  it("troca de credenciais liberta a conta e a nova senha funciona", async () => {
    const t = fx.token(primeiroAcesso);
    const novoEmail = fx.email("novo-trocado");
    const r = await app.inject({
      method: "PATCH",
      url: "/auth/credentials",
      headers: auth(t),
      payload: { senhaAtual: SENHA, novaSenha: "nova-senha-123", novoEmail },
    });
    expect(r.statusCode).toBe(200);

    const livre = await app.inject({ method: "GET", url: "/api/produtos", headers: auth(r.json().token) });
    expect(livre.statusCode).toBe(200);

    expect((await login(novoEmail, "nova-senha-123", "10.0.1.1")).statusCode).toBe(200);
    expect((await login(novoEmail, SENHA, "10.0.1.2")).statusCode).toBe(401);
  });
});

describe("acessos por plano e por utilizador", () => {
  it("plano Start não tem equipa nem contas a pagar", async () => {
    expect((await app.inject({ method: "GET", url: "/api/equipa", headers: auth(adminStartToken) })).statusCode).toBe(403);
    expect(
      (await app.inject({ method: "GET", url: "/api/contas-pagar", headers: auth(adminStartToken) })).statusCode,
    ).toBe(403);
    expect((await app.inject({ method: "GET", url: "/api/produtos", headers: auth(adminStartToken) })).statusCode).toBe(200);
  });

  it("plano Business tem equipa e contas a pagar", async () => {
    expect((await app.inject({ method: "GET", url: "/api/equipa", headers: auth(adminBizToken) })).statusCode).toBe(200);
    expect(
      (await app.inject({ method: "GET", url: "/api/contas-pagar", headers: auth(adminBizToken) })).statusCode,
    ).toBe(200);
  });

  it("funcionário só com 'pedidos': lê clientes, não escreve produtos nem vê contas", async () => {
    expect((await app.inject({ method: "GET", url: "/api/clientes", headers: auth(funcToken) })).statusCode).toBe(200);
    expect(
      (await app.inject({ method: "POST", url: "/api/produtos", headers: auth(funcToken), payload: { nome: "x", categoria: "y", preco: 1 } }))
        .statusCode,
    ).toBe(403);
    expect((await app.inject({ method: "GET", url: "/api/contas-pagar", headers: auth(funcToken) })).statusCode).toBe(403);
    expect((await app.inject({ method: "GET", url: "/api/equipa", headers: auth(funcToken) })).statusCode).toBe(403);
  });

  it("bootstrap só devolve os dados das telas do utilizador", async () => {
    const r = await app.inject({ method: "GET", url: "/api/bootstrap", headers: auth(funcToken) });
    expect(r.statusCode).toBe(200);
    const b = r.json();
    expect(b.acessos).toContain("pedidos");
    expect(b.acessos).not.toContain("equipa");
    expect(b.contasPagar ?? []).toEqual([]);
  });

  it("mudança de acessos pelo admin tem efeito imediato", async () => {
    await app.prisma.user.update({ where: { id: funcionario.id }, data: { acessos: ["pedidos", "contas-pagar"] } });
    expect((await app.inject({ method: "GET", url: "/api/contas-pagar", headers: auth(funcToken) })).statusCode).toBe(200);
    await app.prisma.user.update({ where: { id: funcionario.id }, data: { acessos: ["pedidos"] } });
    expect((await app.inject({ method: "GET", url: "/api/contas-pagar", headers: auth(funcToken) })).statusCode).toBe(403);
  });
});

describe("gestão de equipa", () => {
  const criar = (payload: object, token = adminBizToken) =>
    app.inject({ method: "POST", url: "/api/equipa", headers: auth(token), payload });

  it("administrador cria membro com telas escolhidas", async () => {
    const r = await criar({ email: fx.email("m1"), password: "membro-123", nome: "M1", perfil: "funcionario", acessos: ["pedidos", "clientes"] });
    expect(r.statusCode).toBe(201);
    expect(r.json().acessos.sort()).toEqual(["clientes", "pedidos"]);
  });

  it("exige pelo menos uma tela e recusa telas inexistentes", async () => {
    expect((await criar({ email: fx.email("m2"), password: "membro-123", nome: "M2", perfil: "funcionario" })).statusCode).toBe(400);
    expect(
      (await criar({ email: fx.email("m3"), password: "membro-123", nome: "M3", perfil: "funcionario", acessos: ["inventada"] })).statusCode,
    ).toBe(400);
  });

  it("recusa email repetido", async () => {
    const email = fx.email("m4");
    expect((await criar({ email, password: "membro-123", nome: "M4", perfil: "caixa", acessos: ["caixa"] })).statusCode).toBe(201);
    expect((await criar({ email, password: "membro-123", nome: "M4", perfil: "caixa", acessos: ["caixa"] })).statusCode).toBe(409);
  });

  it("um gerente não atribui telas que ele próprio não tem nem cria administradores", async () => {
    const gerente = await fx.user("gerente", empresaBizId, { perfil: "gerente", acessos: ["pedidos", "equipa"] });
    const t = fx.token(gerente);
    const tela = await criar({ email: fx.email("g1"), password: "membro-123", nome: "G1", perfil: "funcionario", acessos: ["caixa"] }, t);
    expect(tela.statusCode).toBe(403);
    const admin = await criar({ email: fx.email("g2"), password: "membro-123", nome: "G2", perfil: "administrador" }, t);
    expect(admin.statusCode).toBe(403);
  });

  it("funcionário não gere a equipa", async () => {
    expect((await criar({ email: fx.email("f1"), password: "membro-123", nome: "F1", perfil: "caixa", acessos: ["caixa"] }, funcToken)).statusCode).toBe(403);
  });
});

describe("isolamento entre empresas", () => {
  it("uma empresa não vê nem apaga dados de outra", async () => {
    const c = await app.inject({ method: "POST", url: "/api/clientes", headers: auth(adminBizToken), payload: { nome: "Cliente da Biz" } });
    expect(c.statusCode).toBe(201);
    const id = c.json().id;

    const lista = await app.inject({ method: "GET", url: "/api/clientes", headers: auth(adminStartToken) });
    expect(lista.json().map((x: { id: string }) => x.id)).not.toContain(id);

    const del = await app.inject({ method: "DELETE", url: `/api/clientes/${id}`, headers: auth(adminStartToken) });
    expect(del.statusCode).toBe(404);
  });

  it("não se cria pedido com cliente de outra empresa", async () => {
    const c = await app.inject({ method: "POST", url: "/api/clientes", headers: auth(adminBizToken), payload: { nome: "Outro" } });
    const r = await app.inject({
      method: "POST",
      url: "/api/pedidos",
      headers: auth(adminStartToken),
      payload: { clienteId: c.json().id, itens: [{ produtoId: "x", quantidade: 1 }], dataEntrega: "2030-01-01", valor: 10 },
    });
    expect(r.statusCode).toBe(400);
  });
});

describe("produtos, custo e consumo de estoque", () => {
  let farinhaId: string;
  let leiteId: string;
  let produtoId: string;
  let clienteId: string;

  const post = (url: string, payload: object) =>
    app.inject({ method: "POST", url, headers: auth(adminBizToken), payload });

  beforeAll(async () => {
    farinhaId = (await post("/api/ingredientes", { nome: "Farinha", quantidadeAtual: 10, unidade: "kg", precoCompra: 80, quantidadeCompra: 1, estoqueMinimo: 1 })).json().id;
    leiteId = (await post("/api/ingredientes", { nome: "Leite", quantidadeAtual: 10, unidade: "l", precoCompra: 60, quantidadeCompra: 1, estoqueMinimo: 1 })).json().id;
    clienteId = (await post("/api/clientes", { nome: "Cliente Pedidos" })).json().id;
  });

  it("recusa receita com unidade incompatível (g contra l)", async () => {
    const r = await post("/api/produtos", {
      nome: "Errado", categoria: "Bolos", preco: 50,
      receita: [{ ingredienteId: leiteId, quantidade: 500, unidade: "g" }],
    });
    expect(r.statusCode).toBe(400);
    expect(r.json().error).toMatch(/incompatível/i);
  });

  it("recusa receita com ingrediente de outra empresa", async () => {
    const r = await app.inject({
      method: "POST", url: "/api/produtos", headers: auth(adminStartToken),
      payload: { nome: "X", categoria: "Bolos", preco: 50, receita: [{ ingredienteId: farinhaId, quantidade: 1, unidade: "kg" }] },
    });
    expect(r.statusCode).toBe(400);
  });

  it("guarda o rendimento (por omissão 1)", async () => {
    const r = await post("/api/produtos", {
      nome: "Bolo Lote", categoria: "Bolos", preco: 50, tempoPreparoHoras: 2, rendimento: 10,
      receita: [{ ingredienteId: farinhaId, quantidade: 500, unidade: "g" }],
    });
    expect(r.statusCode).toBe(201);
    expect(r.json().rendimento).toBe(10);
    produtoId = r.json().id;

    const sem = await post("/api/produtos", { nome: "Sem rend", categoria: "Bolos", preco: 5 });
    expect(sem.json().rendimento).toBe(1);
  });

  it("rejeita rendimento zero ou negativo", async () => {
    expect((await post("/api/produtos", { nome: "R0", categoria: "B", preco: 1, rendimento: 0 })).statusCode).toBe(400);
    expect((await post("/api/produtos", { nome: "R-", categoria: "B", preco: 1, rendimento: -2 })).statusCode).toBe(400);
  });

  it("guarda o custo unitário no item do pedido", async () => {
    const r = await post("/api/pedidos", {
      clienteId, dataEntrega: "2030-01-01", valor: 250,
      itens: [{ produtoId, quantidade: 5, custoUnitario: 14.01 }],
    });
    expect(r.statusCode).toBe(201);
    expect(r.json().itens[0].custoUnitario).toBe(14.01);
  });

  it("consumir aplica o rendimento e só pode ser feito uma vez", async () => {
    const p = await post("/api/pedidos", {
      clienteId, dataEntrega: "2030-01-02", valor: 250,
      itens: [{ produtoId, quantidade: 5 }],
    });
    const id = p.json().id;

    const r = await app.inject({ method: "POST", url: `/api/pedidos/${id}/consumir`, headers: auth(adminBizToken), payload: {} });
    expect(r.statusCode).toBe(200);
    const farinha = await app.prisma.ingrediente.findUnique({ where: { id: farinhaId } });
    expect(farinha?.quantidadeAtual).toBeCloseTo(9.75); // 5 un × 0,5 kg ÷ 10

    const outra = await app.inject({ method: "POST", url: `/api/pedidos/${id}/consumir`, headers: auth(adminBizToken), payload: {} });
    expect(outra.statusCode).toBe(400);
    expect((await app.prisma.ingrediente.findUnique({ where: { id: farinhaId } }))?.quantidadeAtual).toBeCloseTo(9.75);
  });

  it("recusa consumir com estoque insuficiente e não altera nada", async () => {
    const p = await post("/api/pedidos", {
      clienteId, dataEntrega: "2030-01-03", valor: 1,
      itens: [{ produtoId, quantidade: 100000 }],
    });
    const antes = (await app.prisma.ingrediente.findUnique({ where: { id: farinhaId } }))?.quantidadeAtual;
    const r = await app.inject({ method: "POST", url: `/api/pedidos/${p.json().id}/consumir`, headers: auth(adminBizToken), payload: {} });
    expect(r.statusCode).toBe(400);
    expect(r.json().error).toMatch(/insuficiente/i);
    expect((await app.prisma.ingrediente.findUnique({ where: { id: farinhaId } }))?.quantidadeAtual).toBe(antes);
  });
});
