/**
 * Seed de dados para teste.
 * Executa: npx tsx prisma/seed.ts
 *
 * Credenciais do utilizador de teste:
 *   Email:  teste@bisky.co
 *   Senha:  teste123
 */

import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import pg from "pg";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const HOJE = "2026-07-23";
const d = (offset: number) => {
  const dt = new Date(HOJE + "T12:00:00");
  dt.setDate(dt.getDate() + offset);
  return dt.toISOString().slice(0, 10);
};

async function main() {
  console.log("🌱  A criar utilizador de teste…");

  // ── Utilizador ─────────────────────────────────────────────────────────────
  const passwordHash = await bcrypt.hash("teste123", 10);

  const user = await prisma.user.upsert({
    where: { email: "teste@bisky.co" },
    update: {},
    create: {
      email: "teste@bisky.co",
      passwordHash,
      profile: {
        create: {
          nome: "Ana Confeiteira",
          telefone: "+258 84 123 4567",
          endereco: "Av. Eduardo Mondlane, 123, Maputo",
          negocio: "Doces da Ana",
          papel: "Confeiteira",
          bio: "Especialista em bolos artesanais e sobremesas para todas as ocasiões.",
        },
      },
    },
    include: { profile: true },
  });

  const uid = user.id;
  console.log(`   ✓ Utilizador: ${user.email}  (id: ${uid})`);

  // Apaga dados existentes do utilizador para recomeçar limpo
  await prisma.perda.deleteMany({ where: { userId: uid } });
  await prisma.eventoCalendario.deleteMany({ where: { userId: uid } });
  await prisma.pedido.deleteMany({ where: { userId: uid } });
  await prisma.movimentoCaixa.deleteMany({ where: { userId: uid } });
  await prisma.contaPagar.deleteMany({ where: { userId: uid } });
  await prisma.material.deleteMany({ where: { userId: uid } });
  await prisma.produto.deleteMany({ where: { userId: uid } });
  await prisma.ingrediente.deleteMany({ where: { userId: uid } });
  await prisma.cliente.deleteMany({ where: { userId: uid } });

  // ── Ingredientes ───────────────────────────────────────────────────────────
  console.log("   ✓ Ingredientes…");
  const [farinha, acucar, manteiga, ovos, chocolate, leite, fermento, baunilha, creamCheese, morango] =
    await Promise.all([
      prisma.ingrediente.create({ data: { userId: uid, nome: "Farinha de trigo", quantidadeAtual: 8,  unidade: "kg",  precoCompra: 350,  quantidadeCompra: 25,  estoqueMinimo: 5  } }),
      prisma.ingrediente.create({ data: { userId: uid, nome: "Açúcar refinado",  quantidadeAtual: 3,  unidade: "kg",  precoCompra: 280,  quantidadeCompra: 10,  estoqueMinimo: 4  } }),
      prisma.ingrediente.create({ data: { userId: uid, nome: "Manteiga",         quantidadeAtual: 2,  unidade: "kg",  precoCompra: 520,  quantidadeCompra: 5,   estoqueMinimo: 2  } }),
      prisma.ingrediente.create({ data: { userId: uid, nome: "Ovos",             quantidadeAtual: 24, unidade: "un",  precoCompra: 480,  quantidadeCompra: 30,  estoqueMinimo: 12 } }),
      prisma.ingrediente.create({ data: { userId: uid, nome: "Chocolate em pó",  quantidadeAtual: 600,unidade: "g",   precoCompra: 420,  quantidadeCompra: 1000,estoqueMinimo: 300} }),
      prisma.ingrediente.create({ data: { userId: uid, nome: "Leite integral",   quantidadeAtual: 3,  unidade: "l",   precoCompra: 180,  quantidadeCompra: 6,   estoqueMinimo: 2  } }),
      prisma.ingrediente.create({ data: { userId: uid, nome: "Fermento em pó",   quantidadeAtual: 80, unidade: "g",   precoCompra: 95,   quantidadeCompra: 200, estoqueMinimo: 50 } }),
      prisma.ingrediente.create({ data: { userId: uid, nome: "Extrato de baunilha", quantidadeAtual: 40, unidade: "ml", precoCompra: 150, quantidadeCompra: 100, estoqueMinimo: 20 } }),
      prisma.ingrediente.create({ data: { userId: uid, nome: "Cream cheese",     quantidadeAtual: 0.5,unidade: "kg",  precoCompra: 680,  quantidadeCompra: 2,   estoqueMinimo: 1  } }),
      prisma.ingrediente.create({ data: { userId: uid, nome: "Morangos frescos", quantidadeAtual: 0.3,unidade: "kg",  precoCompra: 350,  quantidadeCompra: 1,   estoqueMinimo: 0.5} }),
    ]);

  // ── Produtos ───────────────────────────────────────────────────────────────
  console.log("   ✓ Produtos…");
  const [boloCho, boloVan, cupcake, redVelvet, boloMor] = await Promise.all([
    prisma.produto.create({
      data: {
        userId: uid,
        nome: "Bolo de Chocolate",
        categoria: "Bolos",
        preco: 1800,
        receita: JSON.stringify([
          { ingredienteId: farinha.id,    quantidade: 0.3,  unidade: "kg" },
          { ingredienteId: acucar.id,     quantidade: 0.25, unidade: "kg" },
          { ingredienteId: manteiga.id,   quantidade: 0.15, unidade: "kg" },
          { ingredienteId: ovos.id,       quantidade: 3,    unidade: "un" },
          { ingredienteId: chocolate.id,  quantidade: 80,   unidade: "g"  },
          { ingredienteId: leite.id,      quantidade: 0.2,  unidade: "l"  },
          { ingredienteId: fermento.id,   quantidade: 10,   unidade: "g"  },
        ]),
        modoPreparo: JSON.stringify([
          "Pré-aqueça o forno a 180 °C.",
          "Bata a manteiga com o açúcar até ficar cremoso.",
          "Adicione os ovos um a um.",
          "Misture a farinha, o chocolate e o fermento peneirados.",
          "Alterne com o leite até obter massa homogénea.",
          "Asse por 35–40 minutos.",
        ]),
        materiaisNecessarios: JSON.stringify([]),
      },
    }),
    prisma.produto.create({
      data: {
        userId: uid,
        nome: "Bolo de Baunilha",
        categoria: "Bolos",
        preco: 1600,
        receita: JSON.stringify([
          { ingredienteId: farinha.id,    quantidade: 0.3,  unidade: "kg" },
          { ingredienteId: acucar.id,     quantidade: 0.2,  unidade: "kg" },
          { ingredienteId: manteiga.id,   quantidade: 0.12, unidade: "kg" },
          { ingredienteId: ovos.id,       quantidade: 3,    unidade: "un" },
          { ingredienteId: leite.id,      quantidade: 0.15, unidade: "l"  },
          { ingredienteId: fermento.id,   quantidade: 10,   unidade: "g"  },
          { ingredienteId: baunilha.id,   quantidade: 5,    unidade: "ml" },
        ]),
        modoPreparo: JSON.stringify([
          "Pré-aqueça o forno a 175 °C.",
          "Bata manteiga e açúcar até ficarem fofinhos.",
          "Adicione os ovos e o extrato de baunilha.",
          "Incorpore farinha e fermento alternando com o leite.",
          "Asse por 30–35 minutos.",
        ]),
        materiaisNecessarios: JSON.stringify([]),
      },
    }),
    prisma.produto.create({
      data: {
        userId: uid,
        nome: "Cupcakes de Morango",
        categoria: "Cupcakes",
        preco: 120,
        receita: JSON.stringify([
          { ingredienteId: farinha.id,    quantidade: 0.05, unidade: "kg" },
          { ingredienteId: acucar.id,     quantidade: 0.04, unidade: "kg" },
          { ingredienteId: manteiga.id,   quantidade: 0.03, unidade: "kg" },
          { ingredienteId: ovos.id,       quantidade: 1,    unidade: "un" },
          { ingredienteId: morango.id,    quantidade: 0.03, unidade: "kg" },
          { ingredienteId: creamCheese.id,quantidade: 0.04, unidade: "kg" },
        ]),
        modoPreparo: JSON.stringify([
          "Misture os ingredientes secos.",
          "Bata a manteiga e o açúcar, adicione o ovo.",
          "Una as misturas e adicione os morangos picados.",
          "Asse a 180 °C por 20 minutos.",
          "Finalize com cobertura de cream cheese e morango fresco.",
        ]),
        materiaisNecessarios: JSON.stringify([]),
      },
    }),
    prisma.produto.create({
      data: {
        userId: uid,
        nome: "Bolo Red Velvet",
        categoria: "Bolos",
        preco: 2200,
        receita: JSON.stringify([
          { ingredienteId: farinha.id,    quantidade: 0.28, unidade: "kg" },
          { ingredienteId: acucar.id,     quantidade: 0.22, unidade: "kg" },
          { ingredienteId: manteiga.id,   quantidade: 0.12, unidade: "kg" },
          { ingredienteId: ovos.id,       quantidade: 2,    unidade: "un" },
          { ingredienteId: leite.id,      quantidade: 0.15, unidade: "l"  },
          { ingredienteId: chocolate.id,  quantidade: 20,   unidade: "g"  },
          { ingredienteId: creamCheese.id,quantidade: 0.2,  unidade: "kg" },
          { ingredienteId: fermento.id,   quantidade: 8,    unidade: "g"  },
        ]),
        modoPreparo: JSON.stringify([
          "Pré-aqueça o forno a 175 °C.",
          "Bata a manteiga com o açúcar.",
          "Adicione os ovos e o chocolate.",
          "Misture a farinha com o leite alternadamente.",
          "Asse por 35 minutos.",
          "Cubra com frosting de cream cheese.",
        ]),
        materiaisNecessarios: JSON.stringify([]),
      },
    }),
    prisma.produto.create({
      data: {
        userId: uid,
        nome: "Bolo de Cenoura",
        categoria: "Bolos",
        preco: 1500,
        receita: JSON.stringify([
          { ingredienteId: farinha.id,    quantidade: 0.25, unidade: "kg" },
          { ingredienteId: acucar.id,     quantidade: 0.2,  unidade: "kg" },
          { ingredienteId: ovos.id,       quantidade: 3,    unidade: "un" },
          { ingredienteId: chocolate.id,  quantidade: 60,   unidade: "g"  },
          { ingredienteId: fermento.id,   quantidade: 10,   unidade: "g"  },
        ]),
        modoPreparo: JSON.stringify([
          "Bata os ovos com o açúcar e o óleo.",
          "Adicione as cenouras raladas.",
          "Misture farinha e fermento.",
          "Asse a 180 °C por 40 minutos.",
          "Cubra com calda de chocolate.",
        ]),
        materiaisNecessarios: JSON.stringify([]),
      },
    }),
  ]);

  // ── Materiais ──────────────────────────────────────────────────────────────
  console.log("   ✓ Materiais…");
  await Promise.all([
    prisma.material.create({ data: { userId: uid, nome: "Caixa de bolo (P)",     categoria: "Embalagem",  quantidade: 15,  unidade: "un",   precoUnitario: 45,  estoqueMinimo: 5  } }),
    prisma.material.create({ data: { userId: uid, nome: "Caixa de bolo (G)",     categoria: "Embalagem",  quantidade: 8,   unidade: "un",   precoUnitario: 75,  estoqueMinimo: 5  } }),
    prisma.material.create({ data: { userId: uid, nome: "Caixa de cupcake (x6)", categoria: "Embalagem",  quantidade: 3,   unidade: "un",   precoUnitario: 55,  estoqueMinimo: 5  } }),
    prisma.material.create({ data: { userId: uid, nome: "Fita decorativa",       categoria: "Decoração",  quantidade: 12,  unidade: "metro",precoUnitario: 18,  estoqueMinimo: 5  } }),
    prisma.material.create({ data: { userId: uid, nome: "Luvas descartáveis",    categoria: "Limpeza",    quantidade: 2,   unidade: "caixa",precoUnitario: 180, estoqueMinimo: 1  } }),
    prisma.material.create({ data: { userId: uid, nome: "Saco de papel",         categoria: "Embalagem",  quantidade: 40,  unidade: "un",   precoUnitario: 8,   estoqueMinimo: 20 } }),
  ]);

  // ── Clientes ───────────────────────────────────────────────────────────────
  console.log("   ✓ Clientes…");
  const [maria, joao, fatima, carlos, lucia, pedro] = await Promise.all([
    prisma.cliente.create({ data: { userId: uid, nome: "Maria Silva",        telefone: "+258 84 111 2233", endereco: "Bairro Central, Maputo"     } }),
    prisma.cliente.create({ data: { userId: uid, nome: "João Macuácua",      telefone: "+258 82 444 5566", endereco: "Matola, Maputo"             } }),
    prisma.cliente.create({ data: { userId: uid, nome: "Fátima Nhantumbo",   telefone: "+258 86 777 8899", endereco: "Av. Julius Nyerere, Maputo" } }),
    prisma.cliente.create({ data: { userId: uid, nome: "Carlos Sitoe",       telefone: "+258 84 222 3344", endereco: "Bairro da Sommerschield"    } }),
    prisma.cliente.create({ data: { userId: uid, nome: "Lúcia Chauque",      telefone: "+258 82 555 6677", endereco: "Machava, Maputo"            } }),
    prisma.cliente.create({ data: { userId: uid, nome: "Pedro Mondlane",     telefone: "+258 86 888 9900", endereco: "Polana Caniço, Maputo"      } }),
  ]);

  // ── Pedidos ────────────────────────────────────────────────────────────────
  console.log("   ✓ Pedidos…");
  const pedidos = await Promise.all([
    // Entregues (meses anteriores)
    prisma.pedido.create({ data: { userId: uid, clienteId: maria.id,   itens: JSON.stringify([{ produtoId: boloCho.id,  quantidade: 1 }]),           dataEntrega: d(-45), hora: "10:00", valor: 1800, pago: 1800, estado: "entregue",    criadoEm: d(-50), estoqueConsumido: true  } }),
    prisma.pedido.create({ data: { userId: uid, clienteId: joao.id,    itens: JSON.stringify([{ produtoId: boloVan.id,  quantidade: 1 }]),           dataEntrega: d(-38), hora: "14:00", valor: 1600, pago: 1600, estado: "entregue",    criadoEm: d(-42), estoqueConsumido: true  } }),
    prisma.pedido.create({ data: { userId: uid, clienteId: fatima.id,  itens: JSON.stringify([{ produtoId: cupcake.id,  quantidade: 12 }]),          dataEntrega: d(-30), hora: "09:00", valor: 1440, pago: 1440, estado: "entregue",    criadoEm: d(-35), estoqueConsumido: true  } }),
    prisma.pedido.create({ data: { userId: uid, clienteId: carlos.id,  itens: JSON.stringify([{ produtoId: redVelvet.id,quantidade: 1 }]),           dataEntrega: d(-22), hora: "11:00", valor: 2200, pago: 1100, estado: "entregue",    criadoEm: d(-28), estoqueConsumido: true  } }),
    prisma.pedido.create({ data: { userId: uid, clienteId: lucia.id,   itens: JSON.stringify([{ produtoId: boloCho.id,  quantidade: 1 }, { produtoId: cupcake.id, quantidade: 6 }]), dataEntrega: d(-15), hora: "15:00", valor: 2520, pago: 2520, estado: "entregue", criadoEm: d(-20), estoqueConsumido: true } }),
    prisma.pedido.create({ data: { userId: uid, clienteId: pedro.id,   itens: JSON.stringify([{ produtoId: boloMor.id,  quantidade: 1 }]),           dataEntrega: d(-10), hora: "10:00", valor: 1500, pago: 1500, estado: "entregue",    criadoEm: d(-14), estoqueConsumido: true  } }),
    // Recentes / em curso
    prisma.pedido.create({ data: { userId: uid, clienteId: maria.id,   itens: JSON.stringify([{ produtoId: redVelvet.id,quantidade: 1 }]),           dataEntrega: d(-2),  hora: "16:00", valor: 2200, pago: 2200, estado: "entregue",    criadoEm: d(-5),  estoqueConsumido: true  } }),
    prisma.pedido.create({ data: { userId: uid, clienteId: fatima.id,  itens: JSON.stringify([{ produtoId: boloCho.id,  quantidade: 2 }]),           dataEntrega: d(1),   hora: "09:30", valor: 3600, pago: 1800, estado: "em_producao", criadoEm: d(-3),  estoqueConsumido: false } }),
    prisma.pedido.create({ data: { userId: uid, clienteId: joao.id,    itens: JSON.stringify([{ produtoId: cupcake.id,  quantidade: 24 }]),          dataEntrega: d(2),   hora: "14:00", valor: 2880, pago: 2880, estado: "pronto",       criadoEm: d(-2),  estoqueConsumido: false } }),
    prisma.pedido.create({ data: { userId: uid, clienteId: carlos.id,  itens: JSON.stringify([{ produtoId: boloVan.id,  quantidade: 1 }, { produtoId: cupcake.id, quantidade: 12 }]), dataEntrega: d(5), hora: "11:00", valor: 3040, pago: 0, estado: "pendente", criadoEm: HOJE, estoqueConsumido: false } }),
    prisma.pedido.create({ data: { userId: uid, clienteId: lucia.id,   itens: JSON.stringify([{ produtoId: redVelvet.id,quantidade: 1 }]),           dataEntrega: d(8),   hora: "10:00", valor: 2200, pago: 500,  estado: "pendente",    criadoEm: HOJE,   estoqueConsumido: false } }),
    prisma.pedido.create({ data: { userId: uid, clienteId: pedro.id,   itens: JSON.stringify([{ produtoId: boloCho.id,  quantidade: 1 }, { produtoId: boloMor.id, quantidade: 1 }]), dataEntrega: d(12), hora: "15:00", valor: 3300, pago: 0, estado: "pendente", criadoEm: HOJE, estoqueConsumido: false } }),
  ]);

  // ── Movimentos de Caixa ────────────────────────────────────────────────────
  console.log("   ✓ Movimentos de caixa…");
  await Promise.all([
    // Mês -2
    prisma.movimentoCaixa.create({ data: { userId: uid, tipo: "entrada", descricao: "Bolo de Chocolate – Maria Silva",   valor: 1800, data: d(-45), categoria: "Vendas"      } }),
    prisma.movimentoCaixa.create({ data: { userId: uid, tipo: "entrada", descricao: "Bolo de Baunilha – João Macuácua", valor: 1600, data: d(-38), categoria: "Vendas"      } }),
    prisma.movimentoCaixa.create({ data: { userId: uid, tipo: "saida",   descricao: "Compra de farinha (25 kg)",         valor: 350,  data: d(-40), categoria: "Ingredientes"} }),
    prisma.movimentoCaixa.create({ data: { userId: uid, tipo: "saida",   descricao: "Compra de manteiga",                valor: 520,  data: d(-36), categoria: "Ingredientes"} }),
    prisma.movimentoCaixa.create({ data: { userId: uid, tipo: "saida",   descricao: "Embalagens – Caixas de bolo",       valor: 900,  data: d(-33), categoria: "Materiais"   } }),
    // Mês -1
    prisma.movimentoCaixa.create({ data: { userId: uid, tipo: "entrada", descricao: "Cupcakes x12 – Fátima Nhantumbo",  valor: 1440, data: d(-30), categoria: "Vendas"      } }),
    prisma.movimentoCaixa.create({ data: { userId: uid, tipo: "entrada", descricao: "Red Velvet – Carlos Sitoe",         valor: 2200, data: d(-22), categoria: "Vendas"      } }),
    prisma.movimentoCaixa.create({ data: { userId: uid, tipo: "entrada", descricao: "Combo bolo + cupcakes – Lúcia",    valor: 2520, data: d(-15), categoria: "Vendas"      } }),
    prisma.movimentoCaixa.create({ data: { userId: uid, tipo: "saida",   descricao: "Compra de açúcar (10 kg)",          valor: 280,  data: d(-25), categoria: "Ingredientes"} }),
    prisma.movimentoCaixa.create({ data: { userId: uid, tipo: "saida",   descricao: "Compra de ovos (30 un)",            valor: 480,  data: d(-20), categoria: "Ingredientes"} }),
    prisma.movimentoCaixa.create({ data: { userId: uid, tipo: "saida",   descricao: "Luz e água – Julho",                valor: 1200, data: d(-18), categoria: "Outros"      } }),
    prisma.movimentoCaixa.create({ data: { userId: uid, tipo: "saida",   descricao: "Cream cheese + morangos",           valor: 1030, data: d(-12), categoria: "Ingredientes"} }),
    // Este mês
    prisma.movimentoCaixa.create({ data: { userId: uid, tipo: "entrada", descricao: "Bolo Cenoura – Pedro Mondlane",     valor: 1500, data: d(-10), categoria: "Vendas"      } }),
    prisma.movimentoCaixa.create({ data: { userId: uid, tipo: "entrada", descricao: "Red Velvet – Maria Silva",          valor: 2200, data: d(-2),  categoria: "Vendas"      } }),
    prisma.movimentoCaixa.create({ data: { userId: uid, tipo: "saida",   descricao: "Chocolates e fermento",             valor: 515,  data: d(-8),  categoria: "Ingredientes"} }),
    prisma.movimentoCaixa.create({ data: { userId: uid, tipo: "saida",   descricao: "Fitas e sacos decorativos",         valor: 540,  data: d(-5),  categoria: "Materiais"   } }),
    prisma.movimentoCaixa.create({ data: { userId: uid, tipo: "entrada", descricao: "Sinal – Fátima Nhantumbo",          valor: 1800, data: d(-1),  categoria: "Vendas"      } }),
  ]);

  // ── Contas a Pagar ─────────────────────────────────────────────────────────
  console.log("   ✓ Contas a pagar…");
  await Promise.all([
    prisma.contaPagar.create({ data: { userId: uid, fornecedor: "Fornecedor Farinha",   descricao: "Lote de farinha de trigo (25 kg)",  valor: 350,  vencimento: d(-5),  paga: true,  recorrente: false } }),
    prisma.contaPagar.create({ data: { userId: uid, fornecedor: "Supermercado Shoprite",descricao: "Açúcar, ovos e leite",              valor: 760,  vencimento: d(-3),  paga: true,  recorrente: false } }),
    prisma.contaPagar.create({ data: { userId: uid, fornecedor: "EDM",                  descricao: "Fatura de eletricidade – Julho",    valor: 950,  vencimento: d(2),   paga: false, recorrente: true  } }),
    prisma.contaPagar.create({ data: { userId: uid, fornecedor: "Fornecedor Laticínios",descricao: "Manteiga e cream cheese",            valor: 1200, vencimento: d(5),   paga: false, recorrente: false } }),
    prisma.contaPagar.create({ data: { userId: uid, fornecedor: "Embalagens Moz",       descricao: "Caixas de bolo e sacos (lote)",     valor: 680,  vencimento: d(10),  paga: false, recorrente: false } }),
    prisma.contaPagar.create({ data: { userId: uid, fornecedor: "FIPAG",                descricao: "Conta de água – Julho",             valor: 250,  vencimento: d(15),  paga: false, recorrente: true  } }),
  ]);

  // ── Eventos de Calendário ──────────────────────────────────────────────────
  console.log("   ✓ Eventos…");
  await Promise.all([
    prisma.eventoCalendario.create({ data: { userId: uid, titulo: "Entrega – Fátima (2 bolos de choc.)",  data: d(1),  hora: "09:30", tipo: "pedido"      } }),
    prisma.eventoCalendario.create({ data: { userId: uid, titulo: "Entrega – João (cupcakes x24)",        data: d(2),  hora: "14:00", tipo: "pedido"      } }),
    prisma.eventoCalendario.create({ data: { userId: uid, titulo: "Aniversário da filha – Maria",         data: d(3),  hora: "15:00", tipo: "aniversario" } }),
    prisma.eventoCalendario.create({ data: { userId: uid, titulo: "Entrega – Carlos (bolo + cupcakes)",   data: d(5),  hora: "11:00", tipo: "pedido"      } }),
    prisma.eventoCalendario.create({ data: { userId: uid, titulo: "Casamento – Família Mathe",            data: d(9),  hora: "17:00", tipo: "casamento"   } }),
    prisma.eventoCalendario.create({ data: { userId: uid, titulo: "Entrega – Lúcia (Red Velvet)",         data: d(8),  hora: "10:00", tipo: "pedido"      } }),
    prisma.eventoCalendario.create({ data: { userId: uid, titulo: "Festa de empresa – Mcel",              data: d(14), hora: "12:00", tipo: "festa"       } }),
    prisma.eventoCalendario.create({ data: { userId: uid, titulo: "Entrega – Pedro (2 bolos)",            data: d(12), hora: "15:00", tipo: "pedido"      } }),
  ]);

  // ── Perdas ─────────────────────────────────────────────────────────────────
  console.log("   ✓ Perdas…");
  await Promise.all([
    prisma.perda.create({ data: { userId: uid, tipo: "ingrediente", ingredienteId: morango.id,  quantidade: 0.2, motivo: "Morangos estragados (calor)",         data: d(-12) } }),
    prisma.perda.create({ data: { userId: uid, tipo: "ingrediente", ingredienteId: leite.id,    quantidade: 0.5, motivo: "Leite fora da validade",              data: d(-8)  } }),
    prisma.perda.create({ data: { userId: uid, tipo: "produto",     produtoId: boloVan.id,       quantidade: 1,   motivo: "Bolo caiu durante transporte",        data: d(-4)  } }),
    prisma.perda.create({ data: { userId: uid, tipo: "ingrediente", ingredienteId: ovos.id,      quantidade: 2,   motivo: "Ovos quebrados ao descarregar",       data: d(-1)  } }),
  ]);

  console.log("\n✅  Seed concluído!");
  console.log("   Email:  teste@bisky.co");
  console.log("   Senha:  teste123\n");
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); await pool.end(); });
