/**
 * Script de inicialização mínima — cria apenas o admin do sistema,
 * a configuração global e os planos. Não cria empresas nem dados de demo.
 *
 * Admin:  admin@bisky.co  /  admin123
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
    const hash = await bcrypt.hash("admin123", 12);
    await prisma.user.create({
      data: {
        email: "admin@bisky.co",
        passwordHash: hash,
        isAdmin: true,
        perfil: "administrador",
        profile: { create: { nome: "Administrador Bisky" } },
      },
    });
    console.log("✅  Admin criado:  admin@bisky.co  /  admin123");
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
  const totalPlanos = await prisma.plano.count();
  if (totalPlanos === 0) {
    await Promise.all([
      prisma.plano.create({ data: { nome: "Starter",    descricao: "Para negócios a começar",      maxUtilizadores: 2,    maxPedidos: 100,  preco: 599,  ativo: true } }),
      prisma.plano.create({ data: { nome: "Pro",        descricao: "Para negócios em crescimento", maxUtilizadores: 10,   maxPedidos: null, preco: 1599, ativo: true } }),
      prisma.plano.create({ data: { nome: "Enterprise", descricao: "Para grandes operações",       maxUtilizadores: null, maxPedidos: null, preco: 3999, ativo: true } }),
    ]);
    console.log("✅  Planos criados: Starter, Pro, Enterprise.");
  } else {
    console.log("⚠️   Planos já existem — a ignorar.");
  }

  console.log("\n🎉  Pronto! Acede em /admin com:\n");
  console.log("    Email:  admin@bisky.co");
  console.log("    Senha:  admin123\n");
  console.log("⚠️  Muda a senha após o primeiro acesso!\n");
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); await pool.end(); });
