/**
 * Seed para nova arquitectura empresa-centric.
 *
 * Sistema admin:
 *   Email:  admin@bisky.co
 *   Senha:  admin123
 *
 * Empresa 1 – "Doces da Ana" (trial, 30 dias restantes, Bisky Pro)
 *   Admin:       ana@docesdaana.co / teste123
 *   Funcionário: funcionario@docesdaana.co / teste123
 *
 * Empresa 2 – "Bolos da Joana" (ativa, 60 dias restantes, Bisky Start — 1 utilizador)
 *   Admin:       joana@bolosdajoana.co / teste123
 *
 * Empresa 3 – "Pastelaria Nhangue" (trial, 5 dias restantes, Bisky Pro)
 *   Admin:       admin@pastelarianhangue.co / teste123
 *   Funcionário: staff@pastelarianhangue.co / teste123
 *
 * Empresa 4 – "Confeitaria Yara" (suspensa – login bloqueado)
 *   Admin:       yara@confeitariayara.co / teste123
 *
 * Empresa 5 – "Doces Zinha" (expirada – login bloqueado)
 *   Admin:       zinha@doceszinha.co / teste123
 */

import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import pg from "pg";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const HOJE = new Date().toISOString().slice(0, 10);

function daysFrom(base: string, offset: number): Date {
  const dt = new Date(base + "T12:00:00Z");
  dt.setUTCDate(dt.getUTCDate() + offset);
  return dt;
}
const d = (offset: number) => daysFrom(HOJE, offset).toISOString().slice(0, 10);

async function main() {
  console.log("🌱  A criar dados de seed…\n");

  // ── Limpar tudo ─────────────────────────────────────────────────────────────
  await prisma.auditoriaAdmin.deleteMany();
  await prisma.activacao.deleteMany();
  await prisma.perda.deleteMany();
  await prisma.eventoCalendario.deleteMany();
  await prisma.pedido.deleteMany();
  await prisma.movimentoCaixa.deleteMany();
  await prisma.contaPagar.deleteMany();
  await prisma.material.deleteMany();
  await prisma.produto.deleteMany();
  await prisma.ingrediente.deleteMany();
  await prisma.cliente.deleteMany();
  await prisma.profile.deleteMany();
  await prisma.user.deleteMany();
  await prisma.empresa.deleteMany();
  await prisma.plano.deleteMany();
  await prisma.configuracaoSistema.deleteMany();

  // ── Admin do sistema ────────────────────────────────────────────────────────
  console.log("👤  Admin do sistema…");
  const adminHash = await bcrypt.hash("admin123", 12);
  await prisma.user.create({
    data: {
      email: "admin@bisky.co",
      passwordHash: adminHash,
      isAdmin: true,
      perfil: "administrador",
      profile: { create: { nome: "Administrador Bisky" } },
    },
  });

  // ── Configuração do sistema ─────────────────────────────────────────────────
  await prisma.configuracaoSistema.create({
    data: { nomeSistema: "Bisky", emailSuporte: "suporte@bisky.mz", diasAviso: 7 },
  });

  // ── Planos ──────────────────────────────────────────────────────────────────
  console.log("📋  Planos…");
  const [planoStarter, planoPro, planoBusiness] = await Promise.all([
    prisma.plano.create({ data: { nome: "Bisky Start", descricao: "Para organizar o dia a dia da confeitaria",  preco: 349, ativo: true, temContasFinanceiras: true,  temRelatoriosAvancados: false, temExportacao: false, temEquipa: false } }),
    prisma.plano.create({ data: { nome: "Bisky Pro",   descricao: "Para crescer com mais controlo financeiro", preco: 549, ativo: true, temContasFinanceiras: true,  temRelatoriosAvancados: true,  temExportacao: true,  temEquipa: false } }),
    prisma.plano.create({ data: { nome: "Bisky Business", descricao: "Para equipas que trabalham juntas",     preco: 899, ativo: true, temContasFinanceiras: true,  temRelatoriosAvancados: true,  temExportacao: true,  temEquipa: true  } }),
  ]);

  const hash = await bcrypt.hash("teste123", 12);

  // ══════════════════════════════════════════════════════════════════════════════
  // EMPRESA 1 – Doces da Ana (trial, 30 dias, Pro) — dados completos
  // ══════════════════════════════════════════════════════════════════════════════
  console.log("🏢  Empresa 1 – Doces da Ana…");
  const expAna = daysFrom(HOJE, 30);

  const empresa1 = await prisma.empresa.create({
    data: {
      nome: "Doces da Ana",
      responsavel: "Ana Confeiteira",
      email: "contacto@docesdaana.co",
      telefone: "+258 84 123 4567",
      endereco: "Av. Eduardo Mondlane, 123, Maputo",
      estado: "trial",
      planoId: planoBusiness.id,
      dataExpiracao: expAna,
    },
  });
  await prisma.activacao.create({ data: { empresaId: empresa1.id, planoId: planoBusiness.id, dataInicio: daysFrom(HOJE, -30), dataFim: expAna } });
  await prisma.auditoriaAdmin.create({ data: { tipo: "empresa_criada", descricao: `Empresa "Doces da Ana" criada. Plano: Pro. Estado: trial.`, empresaId: empresa1.id } });

  const eid1 = empresa1.id;

  await Promise.all([
    prisma.user.create({ data: { email: "ana@docesdaana.co",           passwordHash: hash, empresaId: eid1, perfil: "administrador", profile: { create: { nome: "Ana Confeiteira",  telefone: "+258 84 123 4567", endereco: "Av. Eduardo Mondlane, 123, Maputo", bio: "Especialista em bolos artesanais." } } } }),
    prisma.user.create({ data: { email: "funcionario@docesdaana.co",   passwordHash: hash, acessos: ["dashboard","pedidos","clientes","produtos","calendario"], empresaId: eid1, perfil: "funcionario",   profile: { create: { nome: "Carlos Assistente" } } } }),
  ]);

  const [farinha, acucar, manteiga, ovos, chocolate, leite, fermento, baunilha, creamCheese, morango] = await Promise.all([
    prisma.ingrediente.create({ data: { empresaId: eid1, nome: "Farinha de trigo",    quantidadeAtual: 8,   unidade: "kg",  precoCompra: 350, quantidadeCompra: 25,   estoqueMinimo: 5   } }),
    prisma.ingrediente.create({ data: { empresaId: eid1, nome: "Açúcar refinado",     quantidadeAtual: 3,   unidade: "kg",  precoCompra: 280, quantidadeCompra: 10,   estoqueMinimo: 4   } }),
    prisma.ingrediente.create({ data: { empresaId: eid1, nome: "Manteiga",            quantidadeAtual: 2,   unidade: "kg",  precoCompra: 520, quantidadeCompra: 5,    estoqueMinimo: 2   } }),
    prisma.ingrediente.create({ data: { empresaId: eid1, nome: "Ovos",                quantidadeAtual: 24,  unidade: "un",  precoCompra: 480, quantidadeCompra: 30,   estoqueMinimo: 12  } }),
    prisma.ingrediente.create({ data: { empresaId: eid1, nome: "Chocolate em pó",     quantidadeAtual: 600, unidade: "g",   precoCompra: 420, quantidadeCompra: 1000, estoqueMinimo: 300 } }),
    prisma.ingrediente.create({ data: { empresaId: eid1, nome: "Leite integral",      quantidadeAtual: 3,   unidade: "l",   precoCompra: 180, quantidadeCompra: 6,    estoqueMinimo: 2   } }),
    prisma.ingrediente.create({ data: { empresaId: eid1, nome: "Fermento em pó",      quantidadeAtual: 80,  unidade: "g",   precoCompra: 95,  quantidadeCompra: 200,  estoqueMinimo: 50  } }),
    prisma.ingrediente.create({ data: { empresaId: eid1, nome: "Extrato de baunilha", quantidadeAtual: 40,  unidade: "ml",  precoCompra: 150, quantidadeCompra: 100,  estoqueMinimo: 20  } }),
    prisma.ingrediente.create({ data: { empresaId: eid1, nome: "Cream cheese",        quantidadeAtual: 0.5, unidade: "kg",  precoCompra: 680, quantidadeCompra: 2,    estoqueMinimo: 1   } }),
    prisma.ingrediente.create({ data: { empresaId: eid1, nome: "Morangos frescos",    quantidadeAtual: 0.3, unidade: "kg",  precoCompra: 350, quantidadeCompra: 1,    estoqueMinimo: 0.5 } }),
  ]);

  const [boloCho, boloVan, cupcake, redVelvet, boloMor] = await Promise.all([
    prisma.produto.create({ data: { empresaId: eid1, nome: "Bolo de Chocolate", categoria: "Bolos",    preco: 1800, receita: JSON.stringify([{ingredienteId:farinha.id,quantidade:0.3,unidade:"kg"},{ingredienteId:acucar.id,quantidade:0.25,unidade:"kg"},{ingredienteId:manteiga.id,quantidade:0.15,unidade:"kg"},{ingredienteId:ovos.id,quantidade:3,unidade:"un"},{ingredienteId:chocolate.id,quantidade:80,unidade:"g"},{ingredienteId:leite.id,quantidade:0.2,unidade:"l"},{ingredienteId:fermento.id,quantidade:10,unidade:"g"}]), modoPreparo: JSON.stringify(["Pré-aqueça a 180 °C.","Bata a manteiga com o açúcar.","Adicione os ovos.","Misture farinha, chocolate e fermento.","Alterne com leite.","Asse 35–40 min."]), materiaisNecessarios: JSON.stringify([]) } }),
    prisma.produto.create({ data: { empresaId: eid1, nome: "Bolo de Baunilha",  categoria: "Bolos",    preco: 1600, receita: JSON.stringify([{ingredienteId:farinha.id,quantidade:0.3,unidade:"kg"},{ingredienteId:acucar.id,quantidade:0.2,unidade:"kg"},{ingredienteId:manteiga.id,quantidade:0.12,unidade:"kg"},{ingredienteId:ovos.id,quantidade:3,unidade:"un"},{ingredienteId:leite.id,quantidade:0.15,unidade:"l"},{ingredienteId:fermento.id,quantidade:10,unidade:"g"},{ingredienteId:baunilha.id,quantidade:5,unidade:"ml"}]), modoPreparo: JSON.stringify(["Pré-aqueça a 175 °C.","Bata manteiga e açúcar.","Adicione ovos e baunilha.","Incorpore farinha e fermento com leite.","Asse 30–35 min."]), materiaisNecessarios: JSON.stringify([]) } }),
    prisma.produto.create({ data: { empresaId: eid1, nome: "Cupcakes de Morango", categoria: "Cupcakes", preco: 120,  receita: JSON.stringify([{ingredienteId:farinha.id,quantidade:0.05,unidade:"kg"},{ingredienteId:acucar.id,quantidade:0.04,unidade:"kg"},{ingredienteId:manteiga.id,quantidade:0.03,unidade:"kg"},{ingredienteId:ovos.id,quantidade:1,unidade:"un"},{ingredienteId:morango.id,quantidade:0.03,unidade:"kg"},{ingredienteId:creamCheese.id,quantidade:0.04,unidade:"kg"}]), modoPreparo: JSON.stringify(["Misture secos.","Bata manteiga+açúcar, adicione ovo.","Una e junte morangos.","Asse 20 min.","Cubra com cream cheese."]), materiaisNecessarios: JSON.stringify([]) } }),
    prisma.produto.create({ data: { empresaId: eid1, nome: "Bolo Red Velvet",   categoria: "Bolos",    preco: 2200, receita: JSON.stringify([{ingredienteId:farinha.id,quantidade:0.28,unidade:"kg"},{ingredienteId:acucar.id,quantidade:0.22,unidade:"kg"},{ingredienteId:manteiga.id,quantidade:0.12,unidade:"kg"},{ingredienteId:ovos.id,quantidade:2,unidade:"un"},{ingredienteId:leite.id,quantidade:0.15,unidade:"l"},{ingredienteId:chocolate.id,quantidade:20,unidade:"g"},{ingredienteId:creamCheese.id,quantidade:0.2,unidade:"kg"},{ingredienteId:fermento.id,quantidade:8,unidade:"g"}]), modoPreparo: JSON.stringify(["Pré-aqueça 175 °C.","Bata manteiga+açúcar.","Adicione ovos e chocolate.","Misture farinha+leite.","Asse 35 min.","Cubra com cream cheese."]), materiaisNecessarios: JSON.stringify([]) } }),
    prisma.produto.create({ data: { empresaId: eid1, nome: "Bolo de Cenoura",   categoria: "Bolos",    preco: 1500, receita: JSON.stringify([{ingredienteId:farinha.id,quantidade:0.25,unidade:"kg"},{ingredienteId:acucar.id,quantidade:0.2,unidade:"kg"},{ingredienteId:ovos.id,quantidade:3,unidade:"un"},{ingredienteId:chocolate.id,quantidade:60,unidade:"g"},{ingredienteId:fermento.id,quantidade:10,unidade:"g"}]), modoPreparo: JSON.stringify(["Bata ovos, açúcar e óleo.","Adicione cenouras raladas.","Misture farinha+fermento.","Asse 180 °C 40 min.","Cubra com calda de chocolate."]), materiaisNecessarios: JSON.stringify([]) } }),
  ]);

  await Promise.all([
    prisma.material.create({ data: { empresaId: eid1, nome: "Caixa de bolo (P)",     categoria: "Embalagem", quantidade: 15, unidade: "un",    precoUnitario: 45,  estoqueMinimo: 5  } }),
    prisma.material.create({ data: { empresaId: eid1, nome: "Caixa de bolo (G)",     categoria: "Embalagem", quantidade: 8,  unidade: "un",    precoUnitario: 75,  estoqueMinimo: 5  } }),
    prisma.material.create({ data: { empresaId: eid1, nome: "Caixa de cupcake (x6)", categoria: "Embalagem", quantidade: 3,  unidade: "un",    precoUnitario: 55,  estoqueMinimo: 5  } }),
    prisma.material.create({ data: { empresaId: eid1, nome: "Fita decorativa",       categoria: "Decoração", quantidade: 12, unidade: "metro", precoUnitario: 18,  estoqueMinimo: 5  } }),
    prisma.material.create({ data: { empresaId: eid1, nome: "Luvas descartáveis",    categoria: "Limpeza",   quantidade: 2,  unidade: "caixa", precoUnitario: 180, estoqueMinimo: 1  } }),
    prisma.material.create({ data: { empresaId: eid1, nome: "Saco de papel",         categoria: "Embalagem", quantidade: 40, unidade: "un",    precoUnitario: 8,   estoqueMinimo: 20 } }),
  ]);

  const [maria, joao, fatima, carlos, lucia, pedro] = await Promise.all([
    prisma.cliente.create({ data: { empresaId: eid1, nome: "Maria Silva",      telefone: "+258 84 111 2233", endereco: "Bairro Central, Maputo"     } }),
    prisma.cliente.create({ data: { empresaId: eid1, nome: "João Macuácua",    telefone: "+258 82 444 5566", endereco: "Matola, Maputo"             } }),
    prisma.cliente.create({ data: { empresaId: eid1, nome: "Fátima Nhantumbo", telefone: "+258 86 777 8899", endereco: "Av. Julius Nyerere, Maputo" } }),
    prisma.cliente.create({ data: { empresaId: eid1, nome: "Carlos Sitoe",     telefone: "+258 84 222 3344", endereco: "Bairro da Sommerschield"    } }),
    prisma.cliente.create({ data: { empresaId: eid1, nome: "Lúcia Chauque",    telefone: "+258 82 555 6677", endereco: "Machava, Maputo"            } }),
    prisma.cliente.create({ data: { empresaId: eid1, nome: "Pedro Mondlane",   telefone: "+258 86 888 9900", endereco: "Polana Caniço, Maputo"      } }),
  ]);

  await Promise.all([
    prisma.pedido.create({ data: { empresaId: eid1, clienteId: maria.id,  itens: JSON.stringify([{produtoId:boloCho.id,quantidade:1}]),                                          dataEntrega: d(-45), hora: "10:00", valor: 1800, pago: 1800, estado: "entregue",    criadoEm: d(-50), estoqueConsumido: true  } }),
    prisma.pedido.create({ data: { empresaId: eid1, clienteId: joao.id,   itens: JSON.stringify([{produtoId:boloVan.id,quantidade:1}]),                                          dataEntrega: d(-38), hora: "14:00", valor: 1600, pago: 1600, estado: "entregue",    criadoEm: d(-42), estoqueConsumido: true  } }),
    prisma.pedido.create({ data: { empresaId: eid1, clienteId: fatima.id, itens: JSON.stringify([{produtoId:cupcake.id,quantidade:12}]),                                         dataEntrega: d(-30), hora: "09:00", valor: 1440, pago: 1440, estado: "entregue",    criadoEm: d(-35), estoqueConsumido: true  } }),
    prisma.pedido.create({ data: { empresaId: eid1, clienteId: carlos.id, itens: JSON.stringify([{produtoId:redVelvet.id,quantidade:1}]),                                        dataEntrega: d(-22), hora: "11:00", valor: 2200, pago: 1100, estado: "entregue",    criadoEm: d(-28), estoqueConsumido: true  } }),
    prisma.pedido.create({ data: { empresaId: eid1, clienteId: lucia.id,  itens: JSON.stringify([{produtoId:boloCho.id,quantidade:1},{produtoId:cupcake.id,quantidade:6}]),      dataEntrega: d(-15), hora: "15:00", valor: 2520, pago: 2520, estado: "entregue",    criadoEm: d(-20), estoqueConsumido: true  } }),
    prisma.pedido.create({ data: { empresaId: eid1, clienteId: pedro.id,  itens: JSON.stringify([{produtoId:boloMor.id,quantidade:1}]),                                          dataEntrega: d(-10), hora: "10:00", valor: 1500, pago: 1500, estado: "entregue",    criadoEm: d(-14), estoqueConsumido: true  } }),
    prisma.pedido.create({ data: { empresaId: eid1, clienteId: maria.id,  itens: JSON.stringify([{produtoId:redVelvet.id,quantidade:1}]),                                        dataEntrega: d(-2),  hora: "16:00", valor: 2200, pago: 2200, estado: "entregue",    criadoEm: d(-5),  estoqueConsumido: true  } }),
    prisma.pedido.create({ data: { empresaId: eid1, clienteId: fatima.id, itens: JSON.stringify([{produtoId:boloCho.id,quantidade:2}]),                                          dataEntrega: d(1),   hora: "09:30", valor: 3600, pago: 1800, estado: "em_producao", criadoEm: d(-3),  estoqueConsumido: false } }),
    prisma.pedido.create({ data: { empresaId: eid1, clienteId: joao.id,   itens: JSON.stringify([{produtoId:cupcake.id,quantidade:24}]),                                         dataEntrega: d(2),   hora: "14:00", valor: 2880, pago: 2880, estado: "pronto",       criadoEm: d(-2),  estoqueConsumido: false } }),
    prisma.pedido.create({ data: { empresaId: eid1, clienteId: carlos.id, itens: JSON.stringify([{produtoId:boloVan.id,quantidade:1},{produtoId:cupcake.id,quantidade:12}]),     dataEntrega: d(5),   hora: "11:00", valor: 3040, pago: 0,    estado: "pendente",    criadoEm: HOJE,   estoqueConsumido: false } }),
    prisma.pedido.create({ data: { empresaId: eid1, clienteId: lucia.id,  itens: JSON.stringify([{produtoId:redVelvet.id,quantidade:1}]),                                        dataEntrega: d(8),   hora: "10:00", valor: 2200, pago: 500,  estado: "pendente",    criadoEm: HOJE,   estoqueConsumido: false } }),
    prisma.pedido.create({ data: { empresaId: eid1, clienteId: pedro.id,  itens: JSON.stringify([{produtoId:boloCho.id,quantidade:1},{produtoId:boloMor.id,quantidade:1}]),      dataEntrega: d(12),  hora: "15:00", valor: 3300, pago: 0,    estado: "pendente",    criadoEm: HOJE,   estoqueConsumido: false } }),
  ]);

  await Promise.all([
    prisma.movimentoCaixa.create({ data: { empresaId: eid1, tipo: "entrada", descricao: "Bolo de Chocolate – Maria",   valor: 1800, data: d(-45), categoria: "Vendas"       } }),
    prisma.movimentoCaixa.create({ data: { empresaId: eid1, tipo: "entrada", descricao: "Bolo de Baunilha – João",     valor: 1600, data: d(-38), categoria: "Vendas"       } }),
    prisma.movimentoCaixa.create({ data: { empresaId: eid1, tipo: "saida",   descricao: "Compra de farinha (25 kg)",   valor: 350,  data: d(-40), categoria: "Ingredientes" } }),
    prisma.movimentoCaixa.create({ data: { empresaId: eid1, tipo: "saida",   descricao: "Compra de manteiga",          valor: 520,  data: d(-36), categoria: "Ingredientes" } }),
    prisma.movimentoCaixa.create({ data: { empresaId: eid1, tipo: "saida",   descricao: "Embalagens – Caixas de bolo", valor: 900,  data: d(-33), categoria: "Materiais"    } }),
    prisma.movimentoCaixa.create({ data: { empresaId: eid1, tipo: "entrada", descricao: "Cupcakes x12 – Fátima",       valor: 1440, data: d(-30), categoria: "Vendas"       } }),
    prisma.movimentoCaixa.create({ data: { empresaId: eid1, tipo: "entrada", descricao: "Red Velvet – Carlos",         valor: 2200, data: d(-22), categoria: "Vendas"       } }),
    prisma.movimentoCaixa.create({ data: { empresaId: eid1, tipo: "entrada", descricao: "Combo bolo+cupcakes – Lúcia", valor: 2520, data: d(-15), categoria: "Vendas"       } }),
    prisma.movimentoCaixa.create({ data: { empresaId: eid1, tipo: "saida",   descricao: "Compra de açúcar (10 kg)",    valor: 280,  data: d(-25), categoria: "Ingredientes" } }),
    prisma.movimentoCaixa.create({ data: { empresaId: eid1, tipo: "saida",   descricao: "Compra de ovos (30 un)",      valor: 480,  data: d(-20), categoria: "Ingredientes" } }),
    prisma.movimentoCaixa.create({ data: { empresaId: eid1, tipo: "saida",   descricao: "Luz e água – Julho",          valor: 1200, data: d(-18), categoria: "Outros"       } }),
    prisma.movimentoCaixa.create({ data: { empresaId: eid1, tipo: "entrada", descricao: "Bolo Cenoura – Pedro",        valor: 1500, data: d(-10), categoria: "Vendas"       } }),
    prisma.movimentoCaixa.create({ data: { empresaId: eid1, tipo: "entrada", descricao: "Red Velvet – Maria",          valor: 2200, data: d(-2),  categoria: "Vendas"       } }),
    prisma.movimentoCaixa.create({ data: { empresaId: eid1, tipo: "saida",   descricao: "Chocolates e fermento",       valor: 515,  data: d(-8),  categoria: "Ingredientes" } }),
    prisma.movimentoCaixa.create({ data: { empresaId: eid1, tipo: "entrada", descricao: "Sinal – Fátima",              valor: 1800, data: d(-1),  categoria: "Vendas"       } }),
  ]);

  await Promise.all([
    prisma.contaPagar.create({ data: { empresaId: eid1, fornecedor: "Fornecedor Farinha",    descricao: "Lote farinha (25 kg)",    valor: 350,  vencimento: d(-5), paga: true,  recorrente: false } }),
    prisma.contaPagar.create({ data: { empresaId: eid1, fornecedor: "Supermercado Shoprite", descricao: "Açúcar, ovos e leite",    valor: 760,  vencimento: d(-3), paga: true,  recorrente: false } }),
    prisma.contaPagar.create({ data: { empresaId: eid1, fornecedor: "EDM",                   descricao: "Fatura de eletricidade",  valor: 950,  vencimento: d(2),  paga: false, recorrente: true  } }),
    prisma.contaPagar.create({ data: { empresaId: eid1, fornecedor: "Fornecedor Laticínios", descricao: "Manteiga e cream cheese", valor: 1200, vencimento: d(5),  paga: false, recorrente: false } }),
    prisma.contaPagar.create({ data: { empresaId: eid1, fornecedor: "Embalagens Moz",        descricao: "Caixas e sacos (lote)",   valor: 680,  vencimento: d(10), paga: false, recorrente: false } }),
    prisma.contaPagar.create({ data: { empresaId: eid1, fornecedor: "FIPAG",                 descricao: "Conta de água",           valor: 250,  vencimento: d(15), paga: false, recorrente: true  } }),
  ]);

  await Promise.all([
    prisma.eventoCalendario.create({ data: { empresaId: eid1, titulo: "Entrega – Fátima (2 bolos)",    data: d(1),  hora: "09:30", tipo: "pedido"      } }),
    prisma.eventoCalendario.create({ data: { empresaId: eid1, titulo: "Entrega – João (cupcakes x24)", data: d(2),  hora: "14:00", tipo: "pedido"      } }),
    prisma.eventoCalendario.create({ data: { empresaId: eid1, titulo: "Aniversário – Maria",           data: d(3),  hora: "15:00", tipo: "aniversario" } }),
    prisma.eventoCalendario.create({ data: { empresaId: eid1, titulo: "Entrega – Carlos",              data: d(5),  hora: "11:00", tipo: "pedido"      } }),
    prisma.eventoCalendario.create({ data: { empresaId: eid1, titulo: "Casamento – Família Mathe",     data: d(9),  hora: "17:00", tipo: "casamento"   } }),
    prisma.eventoCalendario.create({ data: { empresaId: eid1, titulo: "Entrega – Lúcia (Red Velvet)",  data: d(8),  hora: "10:00", tipo: "pedido"      } }),
    prisma.eventoCalendario.create({ data: { empresaId: eid1, titulo: "Festa de empresa – Mcel",       data: d(14), hora: "12:00", tipo: "festa"       } }),
  ]);

  await Promise.all([
    prisma.perda.create({ data: { empresaId: eid1, tipo: "ingrediente", ingredienteId: morango.id, quantidade: 0.2, motivo: "Morangos estragados",         data: d(-12) } }),
    prisma.perda.create({ data: { empresaId: eid1, tipo: "ingrediente", ingredienteId: leite.id,   quantidade: 0.5, motivo: "Leite fora da validade",       data: d(-8)  } }),
    prisma.perda.create({ data: { empresaId: eid1, tipo: "produto",     produtoId: boloVan.id,     quantidade: 1,   motivo: "Bolo caiu no transporte",      data: d(-4)  } }),
    prisma.perda.create({ data: { empresaId: eid1, tipo: "ingrediente", ingredienteId: ovos.id,    quantidade: 2,   motivo: "Ovos quebrados ao descarregar", data: d(-1)  } }),
  ]);

  // ══════════════════════════════════════════════════════════════════════════════
  // EMPRESA 2 – Bolos da Joana (ativa, 60 dias, Bisky Start) — sem email
  // ══════════════════════════════════════════════════════════════════════════════
  console.log("🏢  Empresa 2 – Bolos da Joana…");
  const expJoana = daysFrom(HOJE, 60);

  const empresa2 = await prisma.empresa.create({
    data: {
      nome: "Bolos da Joana",
      responsavel: "Joana Mateus",
      telefone: "+258 82 987 6543",
      endereco: "Matola Rio, Maputo",
      estado: "ativa",
      planoId: planoStarter.id,
      dataExpiracao: expJoana,
    },
  });
  await prisma.activacao.create({ data: { empresaId: empresa2.id, planoId: planoStarter.id, dataInicio: daysFrom(HOJE, -30), dataFim: expJoana } });
  await prisma.auditoriaAdmin.create({ data: { tipo: "empresa_criada", descricao: `Empresa "Bolos da Joana" criada. Plano: Bisky Start. Estado: ativa.`, empresaId: empresa2.id } });

  const eid2 = empresa2.id;

  // Bisky Start permite só 1 utilizador — Joana é o único.
  await prisma.user.create({ data: { email: "joana@bolosdajoana.co", passwordHash: hash, empresaId: eid2, perfil: "administrador", profile: { create: { nome: "Joana Mateus", telefone: "+258 82 987 6543", bio: "Confeiteira especializada em bolos personalizados." } } } });

  const [far2, ac2, mant2, ov2, choc2, leit2] = await Promise.all([
    prisma.ingrediente.create({ data: { empresaId: eid2, nome: "Farinha",         quantidadeAtual: 5,   unidade: "kg", precoCompra: 350, quantidadeCompra: 25, estoqueMinimo: 3 } }),
    prisma.ingrediente.create({ data: { empresaId: eid2, nome: "Açúcar",          quantidadeAtual: 2,   unidade: "kg", precoCompra: 280, quantidadeCompra: 10, estoqueMinimo: 2 } }),
    prisma.ingrediente.create({ data: { empresaId: eid2, nome: "Manteiga",        quantidadeAtual: 1.5, unidade: "kg", precoCompra: 520, quantidadeCompra: 5,  estoqueMinimo: 1 } }),
    prisma.ingrediente.create({ data: { empresaId: eid2, nome: "Ovos",            quantidadeAtual: 18,  unidade: "un", precoCompra: 480, quantidadeCompra: 30, estoqueMinimo: 6 } }),
    prisma.ingrediente.create({ data: { empresaId: eid2, nome: "Chocolate",       quantidadeAtual: 400, unidade: "g",  precoCompra: 420, quantidadeCompra: 500,estoqueMinimo: 100} }),
    prisma.ingrediente.create({ data: { empresaId: eid2, nome: "Leite",           quantidadeAtual: 2,   unidade: "l",  precoCompra: 180, quantidadeCompra: 6,  estoqueMinimo: 1 } }),
  ]);

  const [pBoloCho2, pCupcake2] = await Promise.all([
    prisma.produto.create({ data: { empresaId: eid2, nome: "Bolo Chocolate Clássico", categoria: "Bolos",    preco: 1700, receita: JSON.stringify([{ingredienteId:far2.id,quantidade:0.3,unidade:"kg"},{ingredienteId:ac2.id,quantidade:0.2,unidade:"kg"},{ingredienteId:mant2.id,quantidade:0.15,unidade:"kg"},{ingredienteId:ov2.id,quantidade:3,unidade:"un"},{ingredienteId:choc2.id,quantidade:80,unidade:"g"},{ingredienteId:leit2.id,quantidade:0.2,unidade:"l"}]), modoPreparo: JSON.stringify(["Pré-aqueça a 180 °C.","Misture tudo.","Asse 35 min."]), materiaisNecessarios: JSON.stringify([]) } }),
    prisma.produto.create({ data: { empresaId: eid2, nome: "Cupcakes Variados",        categoria: "Cupcakes", preco: 100,  receita: JSON.stringify([{ingredienteId:far2.id,quantidade:0.05,unidade:"kg"},{ingredienteId:ac2.id,quantidade:0.04,unidade:"kg"},{ingredienteId:mant2.id,quantidade:0.03,unidade:"kg"},{ingredienteId:ov2.id,quantidade:1,unidade:"un"}]),             modoPreparo: JSON.stringify(["Misture.","Asse 20 min."]), materiaisNecessarios: JSON.stringify([]) } }),
  ]);

  const [cli2a, cli2b, cli2c] = await Promise.all([
    prisma.cliente.create({ data: { empresaId: eid2, nome: "Beatriz Cossa",  telefone: "+258 84 333 4455" } }),
    prisma.cliente.create({ data: { empresaId: eid2, nome: "Manuel Tembe",   telefone: "+258 82 666 7788" } }),
    prisma.cliente.create({ data: { empresaId: eid2, nome: "Sofia Mahlangu", telefone: "+258 86 999 0011" } }),
  ]);

  await Promise.all([
    prisma.pedido.create({ data: { empresaId: eid2, clienteId: cli2a.id, itens: JSON.stringify([{produtoId:pBoloCho2.id,quantidade:1}]),    dataEntrega: d(-20), hora:"10:00", valor: 1700, pago: 1700, estado:"entregue",    criadoEm: d(-25), estoqueConsumido: true  } }),
    prisma.pedido.create({ data: { empresaId: eid2, clienteId: cli2b.id, itens: JSON.stringify([{produtoId:pCupcake2.id,quantidade:12}]),   dataEntrega: d(-10), hora:"14:00", valor: 1200, pago: 600,  estado:"entregue",    criadoEm: d(-14), estoqueConsumido: true  } }),
    prisma.pedido.create({ data: { empresaId: eid2, clienteId: cli2c.id, itens: JSON.stringify([{produtoId:pBoloCho2.id,quantidade:1}]),    dataEntrega: d(3),   hora:"11:00", valor: 1700, pago: 0,    estado:"pendente",    criadoEm: HOJE,   estoqueConsumido: false } }),
    prisma.pedido.create({ data: { empresaId: eid2, clienteId: cli2a.id, itens: JSON.stringify([{produtoId:pCupcake2.id,quantidade:6}]),    dataEntrega: d(7),   hora:"09:00", valor: 600,  pago: 600,  estado:"em_producao", criadoEm: d(-1),  estoqueConsumido: false } }),
  ]);

  await Promise.all([
    prisma.movimentoCaixa.create({ data: { empresaId: eid2, tipo: "entrada", descricao: "Bolo – Beatriz",         valor: 1700, data: d(-20), categoria: "Vendas"       } }),
    prisma.movimentoCaixa.create({ data: { empresaId: eid2, tipo: "entrada", descricao: "Cupcakes – Manuel",      valor: 1200, data: d(-10), categoria: "Vendas"       } }),
    prisma.movimentoCaixa.create({ data: { empresaId: eid2, tipo: "saida",   descricao: "Ingredientes lote",      valor: 850,  data: d(-15), categoria: "Ingredientes" } }),
    prisma.movimentoCaixa.create({ data: { empresaId: eid2, tipo: "saida",   descricao: "Electricidade",          valor: 750,  data: d(-5),  categoria: "Outros"       } }),
  ]);

  await prisma.contaPagar.create({ data: { empresaId: eid2, fornecedor: "EDM", descricao: "Electricidade – Julho", valor: 750, vencimento: d(5), paga: false, recorrente: true } });

  // ══════════════════════════════════════════════════════════════════════════════
  // EMPRESA 3 – Pastelaria Nhangue (trial, 5 dias restantes, Pro) — aviso de expiração
  // ══════════════════════════════════════════════════════════════════════════════
  console.log("🏢  Empresa 3 – Pastelaria Nhangue (trial a expirar)…");
  const expNhangue = daysFrom(HOJE, 5);

  const empresa3 = await prisma.empresa.create({
    data: {
      nome: "Pastelaria Nhangue",
      responsavel: "Dina Nhangue",
      email: "dina@pastelarianhangue.co",
      telefone: "+258 86 555 1234",
      endereco: "Bairro Polana, Maputo",
      estado: "trial",
      planoId: planoBusiness.id,
      dataExpiracao: expNhangue,
    },
  });
  await prisma.activacao.create({ data: { empresaId: empresa3.id, planoId: planoBusiness.id, dataInicio: daysFrom(HOJE, -25), dataFim: expNhangue } });
  await prisma.auditoriaAdmin.create({ data: { tipo: "empresa_criada", descricao: `Empresa "Pastelaria Nhangue" criada. Plano: Pro. Estado: trial.`, empresaId: empresa3.id } });

  const eid3 = empresa3.id;

  await Promise.all([
    prisma.user.create({ data: { email: "admin@pastelarianhangue.co", passwordHash: hash, empresaId: eid3, perfil: "administrador", profile: { create: { nome: "Dina Nhangue",     telefone: "+258 86 555 1234" } } } }),
    prisma.user.create({ data: { email: "staff@pastelarianhangue.co", passwordHash: hash, acessos: ["dashboard","pedidos","clientes","produtos","calendario"], empresaId: eid3, perfil: "funcionario",   profile: { create: { nome: "Tomás Funcionário" } } } }),
  ]);

  const [far3, ac3, mant3, ov3] = await Promise.all([
    prisma.ingrediente.create({ data: { empresaId: eid3, nome: "Farinha",   quantidadeAtual: 3,   unidade: "kg", precoCompra: 350, quantidadeCompra: 10, estoqueMinimo: 2 } }),
    prisma.ingrediente.create({ data: { empresaId: eid3, nome: "Açúcar",    quantidadeAtual: 1.5, unidade: "kg", precoCompra: 280, quantidadeCompra: 5,  estoqueMinimo: 1 } }),
    prisma.ingrediente.create({ data: { empresaId: eid3, nome: "Manteiga",  quantidadeAtual: 0.8, unidade: "kg", precoCompra: 520, quantidadeCompra: 2,  estoqueMinimo: 1 } }),
    prisma.ingrediente.create({ data: { empresaId: eid3, nome: "Ovos",      quantidadeAtual: 10,  unidade: "un", precoCompra: 480, quantidadeCompra: 20, estoqueMinimo: 6 } }),
  ]);

  const pBolo3 = await prisma.produto.create({
    data: { empresaId: eid3, nome: "Pastel de nata", categoria: "Doces", preco: 50, receita: JSON.stringify([{ingredienteId:far3.id,quantidade:0.05,unidade:"kg"},{ingredienteId:ac3.id,quantidade:0.02,unidade:"kg"},{ingredienteId:mant3.id,quantidade:0.01,unidade:"kg"},{ingredienteId:ov3.id,quantidade:1,unidade:"un"}]), modoPreparo: JSON.stringify(["Prepare a massa.","Encha as formas.","Asse 200 °C 15 min."]), materiaisNecessarios: JSON.stringify([]) },
  });

  const cli3 = await prisma.cliente.create({ data: { empresaId: eid3, nome: "Armindo Cuna", telefone: "+258 84 777 8899" } });

  await prisma.pedido.create({ data: { empresaId: eid3, clienteId: cli3.id, itens: JSON.stringify([{produtoId:pBolo3.id,quantidade:20}]), dataEntrega: d(2), hora:"08:00", valor: 1000, pago: 1000, estado:"pronto", criadoEm: d(-1), estoqueConsumido: false } });

  await Promise.all([
    prisma.movimentoCaixa.create({ data: { empresaId: eid3, tipo: "entrada", descricao: "Pastéis – Armindo", valor: 1000, data: d(-1), categoria: "Vendas"       } }),
    prisma.movimentoCaixa.create({ data: { empresaId: eid3, tipo: "saida",   descricao: "Ingredientes",      valor: 430,  data: d(-5), categoria: "Ingredientes" } }),
  ]);

  // ══════════════════════════════════════════════════════════════════════════════
  // EMPRESA 4 – Confeitaria Yara (SUSPENSA — login bloqueado)
  // ══════════════════════════════════════════════════════════════════════════════
  console.log("🏢  Empresa 4 – Confeitaria Yara (suspensa)…");
  const expYara = daysFrom(HOJE, -10);

  const empresa4 = await prisma.empresa.create({
    data: {
      nome: "Confeitaria Yara",
      responsavel: "Yara Timana",
      email: "yara@confeitariayara.co",
      telefone: "+258 84 000 1111",
      endereco: "Mavalane, Maputo",
      estado: "suspensa",
      planoId: planoStarter.id,
      dataExpiracao: expYara,
    },
  });
  await prisma.activacao.create({ data: { empresaId: empresa4.id, planoId: planoStarter.id, dataInicio: daysFrom(HOJE, -90), dataFim: expYara } });
  await prisma.auditoriaAdmin.create({ data: { tipo: "empresa_criada",   descricao: `Empresa "Confeitaria Yara" criada. Plano: Bisky Start. Estado: ativa.`, empresaId: empresa4.id } });
  await prisma.auditoriaAdmin.create({ data: { tipo: "empresa_suspensa", descricao: `Empresa "Confeitaria Yara" suspensa por falta de pagamento.`,    empresaId: empresa4.id } });

  const eid4 = empresa4.id;
  await prisma.user.create({ data: { email: "yara@confeitariayara.co", passwordHash: hash, empresaId: eid4, perfil: "administrador", profile: { create: { nome: "Yara Timana" } } } });

  // Dados históricos para a empresa suspensa
  const [far4, ac4] = await Promise.all([
    prisma.ingrediente.create({ data: { empresaId: eid4, nome: "Farinha", quantidadeAtual: 1, unidade: "kg", precoCompra: 350, quantidadeCompra: 5, estoqueMinimo: 2 } }),
    prisma.ingrediente.create({ data: { empresaId: eid4, nome: "Açúcar",  quantidadeAtual: 0.5, unidade: "kg", precoCompra: 280, quantidadeCompra: 5, estoqueMinimo: 1 } }),
  ]);

  const pBolo4 = await prisma.produto.create({ data: { empresaId: eid4, nome: "Bolo simples", categoria: "Bolos", preco: 1200, receita: JSON.stringify([{ingredienteId:far4.id,quantidade:0.3,unidade:"kg"},{ingredienteId:ac4.id,quantidade:0.2,unidade:"kg"}]), modoPreparo: JSON.stringify(["Misture.","Asse."]), materiaisNecessarios: JSON.stringify([]) } });

  const cli4 = await prisma.cliente.create({ data: { empresaId: eid4, nome: "Olívia Mate", telefone: "+258 82 111 2233" } });

  await prisma.pedido.create({ data: { empresaId: eid4, clienteId: cli4.id, itens: JSON.stringify([{produtoId:pBolo4.id,quantidade:1}]), dataEntrega: d(-15), hora:"10:00", valor: 1200, pago: 1200, estado:"entregue", criadoEm: d(-20), estoqueConsumido: true } });

  await Promise.all([
    prisma.movimentoCaixa.create({ data: { empresaId: eid4, tipo: "entrada", descricao: "Bolo – Olívia",   valor: 1200, data: d(-15), categoria: "Vendas" } }),
    prisma.movimentoCaixa.create({ data: { empresaId: eid4, tipo: "saida",   descricao: "Ingredientes",    valor: 350,  data: d(-25), categoria: "Ingredientes" } }),
  ]);

  // ══════════════════════════════════════════════════════════════════════════════
  // EMPRESA 5 – Doces Zinha (EXPIRADA — login bloqueado)
  // ══════════════════════════════════════════════════════════════════════════════
  console.log("🏢  Empresa 5 – Doces Zinha (expirada)…");
  const expZinha = daysFrom(HOJE, -30);

  const empresa5 = await prisma.empresa.create({
    data: {
      nome: "Doces Zinha",
      responsavel: "Zinha Mondlane",
      email: "zinha@doceszinha.co",
      telefone: "+258 86 222 3344",
      endereco: "Bairro Central, Maputo",
      estado: "expirada",
      planoId: planoPro.id,
      dataExpiracao: expZinha,
    },
  });
  await prisma.activacao.create({ data: { empresaId: empresa5.id, planoId: planoPro.id, dataInicio: daysFrom(HOJE, -120), dataFim: expZinha } });
  await prisma.auditoriaAdmin.create({ data: { tipo: "empresa_criada",   descricao: `Empresa "Doces Zinha" criada. Plano: Pro. Estado: trial.`, empresaId: empresa5.id } });
  await prisma.auditoriaAdmin.create({ data: { tipo: "empresa_expirada", descricao: `Subscrição da empresa "Doces Zinha" expirou.`,             empresaId: empresa5.id } });

  const eid5 = empresa5.id;
  await prisma.user.create({ data: { email: "zinha@doceszinha.co", passwordHash: hash, empresaId: eid5, perfil: "administrador", profile: { create: { nome: "Zinha Mondlane" } } } });

  const [far5, ac5, ov5] = await Promise.all([
    prisma.ingrediente.create({ data: { empresaId: eid5, nome: "Farinha", quantidadeAtual: 2,  unidade: "kg", precoCompra: 350, quantidadeCompra: 10, estoqueMinimo: 2 } }),
    prisma.ingrediente.create({ data: { empresaId: eid5, nome: "Açúcar",  quantidadeAtual: 1,  unidade: "kg", precoCompra: 280, quantidadeCompra: 5,  estoqueMinimo: 1 } }),
    prisma.ingrediente.create({ data: { empresaId: eid5, nome: "Ovos",    quantidadeAtual: 6,  unidade: "un", precoCompra: 480, quantidadeCompra: 12, estoqueMinimo: 6 } }),
  ]);

  const pBolo5 = await prisma.produto.create({ data: { empresaId: eid5, nome: "Bolo Tradicional", categoria: "Bolos", preco: 1300, receita: JSON.stringify([{ingredienteId:far5.id,quantidade:0.3,unidade:"kg"},{ingredienteId:ac5.id,quantidade:0.2,unidade:"kg"},{ingredienteId:ov5.id,quantidade:3,unidade:"un"}]), modoPreparo: JSON.stringify(["Misture.","Asse 180 °C 35 min."]), materiaisNecessarios: JSON.stringify([]) } });

  const cli5a = await prisma.cliente.create({ data: { empresaId: eid5, nome: "Lurdes Balate", telefone: "+258 84 444 5566" } });
  const cli5b = await prisma.cliente.create({ data: { empresaId: eid5, nome: "Isaías Nkuna",  telefone: "+258 82 777 8899" } });

  await Promise.all([
    prisma.pedido.create({ data: { empresaId: eid5, clienteId: cli5a.id, itens: JSON.stringify([{produtoId:pBolo5.id,quantidade:1}]), dataEntrega: d(-35), hora:"10:00", valor: 1300, pago: 1300, estado:"entregue", criadoEm: d(-40), estoqueConsumido: true } }),
    prisma.pedido.create({ data: { empresaId: eid5, clienteId: cli5b.id, itens: JSON.stringify([{produtoId:pBolo5.id,quantidade:2}]), dataEntrega: d(-32), hora:"15:00", valor: 2600, pago: 2600, estado:"entregue", criadoEm: d(-38), estoqueConsumido: true } }),
  ]);

  await Promise.all([
    prisma.movimentoCaixa.create({ data: { empresaId: eid5, tipo: "entrada", descricao: "Bolo – Lurdes",  valor: 1300, data: d(-35), categoria: "Vendas"       } }),
    prisma.movimentoCaixa.create({ data: { empresaId: eid5, tipo: "entrada", descricao: "2 bolos – Isaías",valor: 2600, data: d(-32), categoria: "Vendas"       } }),
    prisma.movimentoCaixa.create({ data: { empresaId: eid5, tipo: "saida",   descricao: "Ingredientes",   valor: 480,  data: d(-50), categoria: "Ingredientes" } }),
  ]);

  // ── Resumo ──────────────────────────────────────────────────────────────────
  console.log("\n✅  Seed concluído!\n");
  console.log("┌─────────────────────────────────────────────────────────────────────────┐");
  console.log("│  ADMIN DO SISTEMA                                                       │");
  console.log("│  admin@bisky.co  /  admin123                                            │");
  console.log("├─────────────────────────────────────────────────────────────────────────┤");
  console.log("│  EMPRESA 1 — Doces da Ana  (trial, 30 dias, Bisky Pro)                  │");
  console.log("│  ana@docesdaana.co  /  teste123          — admin                        │");
  console.log("│  funcionario@docesdaana.co  /  teste123  — funcionário                  │");
  console.log("├─────────────────────────────────────────────────────────────────────────┤");
  console.log("│  EMPRESA 2 — Bolos da Joana  (ativa, Bisky Start, 1 utilizador)         │");
  console.log("│  joana@bolosdajoana.co  /  teste123      — admin                        │");
  console.log("├─────────────────────────────────────────────────────────────────────────┤");
  console.log("│  EMPRESA 3 — Pastelaria Nhangue  (trial, ⚠ 5 dias restantes, Bisky Pro) │");
  console.log("│  admin@pastelarianhangue.co  /  teste123 — admin                        │");
  console.log("│  staff@pastelarianhangue.co  /  teste123 — funcionário                  │");
  console.log("├─────────────────────────────────────────────────────────────────────────┤");
  console.log("│  EMPRESA 4 — Confeitaria Yara  (🔒 SUSPENSA — login bloqueado)          │");
  console.log("│  yara@confeitariayara.co  /  teste123    — admin                        │");
  console.log("├─────────────────────────────────────────────────────────────────────────┤");
  console.log("│  EMPRESA 5 — Doces Zinha  (🔒 EXPIRADA — login bloqueado)               │");
  console.log("│  zinha@doceszinha.co  /  teste123        — admin                        │");
  console.log("└─────────────────────────────────────────────────────────────────────────┘");
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); await pool.end(); });
