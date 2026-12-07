/**
 * Script de inicialização mínima — cria apenas o admin do sistema,
 * a configuração global e os planos. Não cria empresas nem dados de demo.
 *
 * Admin:  ADMIN_EMAIL / ADMIN_PASSWORD (ou admin@bisky.co / admin123 por omissão).
 * A troca de email e senha é obrigatória no primeiro login.
 *
 * Uso:
 *   pnpm db:init
 */

import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import pg from "pg";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log("🚀  Inicialização do sistema Bisky…\n");

  // ── Admin do sistema ────────────────────────────────────────────────────────
  const existe = await prisma.user.findFirst({ where: { isAdmin: true } });
  if (existe) {
    console.log("⚠️   Já existe um utilizador admin — a ignorar criação.");
  } else {
    // Credenciais iniciais: variáveis de ambiente, ou valores por omissão.
    // Em ambos os casos o admin é obrigado a trocá-las no primeiro login.
    const adminEmail = (process.env.ADMIN_EMAIL ?? "admin@bisky.co").toLowerCase();
    const adminPassword = process.env.ADMIN_PASSWORD ?? "admin123";
    const hash = await bcrypt.hash(adminPassword, 12);
    await prisma.user.create({
      data: {
        email: adminEmail,
        passwordHash: hash,
        mustChangePassword: true,
        isAdmin: true,
        perfil: "administrador",
        profile: { create: { nome: "Administrador Bisky" } },
      },
    });
    console.log(`✅  Admin criado: ${adminEmail} (troca de credenciais obrigatória no primeiro login)`);
  }

  // ── Configuração do sistema ─────────────────────────────────────────────────
  const configExiste = await prisma.configuracaoSistema.findFirst();
  if (!configExiste) {
    await prisma.configuracaoSistema.create({
      data: { nomeSistema: "Bisky", emailSuporte: "suporte@bisky.mz", diasAviso: 7 },
    });
    console.log("✅  Configuração do sistema criada.");
  } else {
    console.log("⚠️   Configuração do sistema já existe — a ignorar.");
  }

  // ── Planos ──────────────────────────────────────────────────────────────────
  // Cria só os planos que ainda não existem (a migração dos planos pode já ter criado o Business).
  const planos = [
    { nome: "Bisky Start",    descricao: "Para organizar o dia a dia da confeitaria",  preco: 349, temContasFinanceiras: true, temRelatoriosAvancados: false, temExportacao: false, temEquipa: false },
    { nome: "Bisky Pro",      descricao: "Para crescer com mais controlo financeiro", preco: 549, temContasFinanceiras: true, temRelatoriosAvancados: true,  temExportacao: true,  temEquipa: false },
    { nome: "Bisky Business", descricao: "Para equipas que trabalham juntas",         preco: 899, temContasFinanceiras: true, temRelatoriosAvancados: true,  temExportacao: true,  temEquipa: true  },
  ];
  const criados: string[] = [];
  for (const p of planos) {
    const existe = await prisma.plano.findFirst({ where: { nome: p.nome } });
    if (!existe) {
      await prisma.plano.create({ data: { ...p, ativo: true } });
      criados.push(p.nome);
    }
  }
  console.log(criados.length ? `✅  Planos criados: ${criados.join(", ")}.` : "⚠️   Planos já existem — a ignorar.");

  console.log("\n🎉  Pronto! Acede em /admin com:\n");
  console.log("    Email:  admin@bisky.co");
  console.log("    Senha:  admin123\n");
  console.log("⚠️  Muda a senha após o primeiro acesso!\n");
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); await pool.end(); });
