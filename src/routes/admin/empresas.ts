import type { FastifyInstance } from "fastify";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { AppError, sendError } from "../../lib/http.js";
import { novaSenhaSchema } from "../../schemas/index.js";

const criarEmpresaSchema = z.object({
  nome: z.string().min(1),
  responsavel: z.string().min(1),
  email: z.string().email().optional(),
  telefone: z.string().optional(),
  endereco: z.string().optional(),
  planoId: z.string().min(1),
  // Conta do administrador da empresa
  adminEmail: z.string().email(),
  adminPassword: novaSenhaSchema,
  adminNome: z.string().min(1),
  // Acesso
  trial: z.boolean().optional(),
  diasTrial: z.number().int().positive().optional(),
  dataExpiracao: z.string().optional(),
});

const alterarEmpresaSchema = z.object({
  nome: z.string().min(1).optional(),
  responsavel: z.string().min(1).optional(),
  email: z.string().email().optional(),
  telefone: z.string().optional(),
  endereco: z.string().optional(),
  planoId: z.string().optional(),
  estado: z.enum(["ativa", "trial", "suspensa", "expirada"]).optional(),
  dataExpiracao: z.string().optional(),
  motivo: z.string().optional(),
});

function dataExpiracao(trial: boolean, dias: number | undefined, dataStr: string | undefined): Date {
  if (trial && dias) {
    const d = new Date();
    d.setDate(d.getDate() + dias);
    return d;
  }
  if (dataStr) return new Date(dataStr);
  const d = new Date();
  d.setFullYear(d.getFullYear() + 1);
  return d;
}

export async function adminEmpresasRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.adminGuard);

  // Listar todas
  app.get("/admin/empresas", async (request, reply) => {
    try {
      const { q } = request.query as { q?: string };
      const empresas = await app.prisma.empresa.findMany({
        where: q
          ? {
              OR: [
                { nome: { contains: q, mode: "insensitive" } },
                { responsavel: { contains: q, mode: "insensitive" } },
                { email: { contains: q, mode: "insensitive" } },
                { telefone: { contains: q } },
              ],
            }
          : undefined,
        include: {
          plano: { select: { id: true, nome: true, preco: true } },
          _count: { select: { utilizadores: true } },
        },
        orderBy: { createdAt: "desc" },
      });
      return empresas.map(e => ({
        ...e,
        nUtilizadores: e._count.utilizadores,
        _count: undefined,
      }));
    } catch (error) {
      return sendError(reply, error);
    }
  });

  // Detalhe
  app.get<{ Params: { id: string } }>("/admin/empresas/:id", async (request, reply) => {
    try {
      const empresa = await app.prisma.empresa.findUnique({
        where: { id: request.params.id },
        include: {
          plano: true,
          utilizadores: { include: { profile: true }, orderBy: { createdAt: "asc" } },
          activacoes: { include: { plano: { select: { nome: true } } }, orderBy: { dataInicio: "desc" } },
          auditoria: { orderBy: { dataHora: "desc" }, take: 20 },
        },
      });
      if (!empresa) throw new AppError(404, "Empresa não encontrada.");
      return empresa;
    } catch (error) {
      return sendError(reply, error);
    }
  });

  // Criar empresa + admin user + activação
  app.post("/admin/empresas", async (request, reply) => {
    try {
      const body = criarEmpresaSchema.parse(request.body);

      if (body.email) {
        const emailExiste = await app.prisma.empresa.findUnique({ where: { email: body.email.toLowerCase() } });
        if (emailExiste) throw new AppError(409, "Já existe uma empresa com este email.");
      }

      const adminEmailExiste = await app.prisma.user.findUnique({ where: { email: body.adminEmail.toLowerCase() } });
      if (adminEmailExiste) throw new AppError(409, "Já existe um utilizador com o email do administrador.");

      const plano = await app.prisma.plano.findUnique({ where: { id: body.planoId } });
      if (!plano) throw new AppError(400, "Plano inválido.");

      const expiracao = dataExpiracao(body.trial ?? false, body.diasTrial, body.dataExpiracao);
      const estado = body.trial ? "trial" : "ativa";

      const passwordHash = await bcrypt.hash(body.adminPassword, 12);

      const empresa = await app.prisma.$transaction(async (tx) => {
        const emp = await tx.empresa.create({
          data: {
            nome: body.nome.trim(),
            responsavel: body.responsavel.trim(),
            email: body.email ? body.email.toLowerCase().trim() : null,
            telefone: body.telefone?.trim() ?? "",
            endereco: body.endereco?.trim() ?? "",
            planoId: body.planoId,
            estado,
            dataExpiracao: expiracao,
          },
        });

        await tx.user.create({
          data: {
            email: body.adminEmail.toLowerCase().trim(),
            passwordHash,
            empresaId: emp.id,
            perfil: "administrador",
            profile: { create: { nome: body.adminNome.trim() } },
          },
        });

        await tx.activacao.create({
          data: {
            empresaId: emp.id,
            planoId: body.planoId,
            dataInicio: new Date(),
            dataFim: expiracao,
          },
        });

        await tx.auditoriaAdmin.create({
          data: {
            tipo: "empresa_criada",
            descricao: `Empresa "${emp.nome}" criada. Plano: ${plano.nome}. Estado: ${estado}.`,
            empresaId: emp.id,
            adminId: request.user.sub,
          },
        });

        return emp;
      });

      return reply.status(201).send(empresa);
    } catch (error) {
      return sendError(reply, error);
    }
  });

  // Alterar empresa (estado, validade, plano, info)
  app.patch<{ Params: { id: string } }>("/admin/empresas/:id", async (request, reply) => {
    try {
      const body = alterarEmpresaSchema.parse(request.body);
      const empresa = await app.prisma.empresa.findUnique({ where: { id: request.params.id } });
      if (!empresa) throw new AppError(404, "Empresa não encontrada.");

      const dadosUpdate: Record<string, unknown> = {};
      if (body.nome) dadosUpdate.nome = body.nome.trim();
      if (body.responsavel) dadosUpdate.responsavel = body.responsavel.trim();
      if (body.email) dadosUpdate.email = body.email.toLowerCase().trim();
      if (body.telefone !== undefined) dadosUpdate.telefone = body.telefone.trim();
      if (body.endereco !== undefined) dadosUpdate.endereco = body.endereco.trim();
      if (body.planoId) dadosUpdate.planoId = body.planoId;
      if (body.estado) dadosUpdate.estado = body.estado;
      if (body.dataExpiracao) dadosUpdate.dataExpiracao = new Date(body.dataExpiracao);

      // Determinar tipo de auditoria
      let tipoAuditoria: "empresa_suspensa" | "empresa_reativada" | "validade_alterada" | "plano_alterado" | undefined;
      let descAuditoria = "";

      if (body.estado === "suspensa" && empresa.estado !== "suspensa") {
        tipoAuditoria = "empresa_suspensa";
        descAuditoria = `Empresa suspensa. ${body.motivo ? "Motivo: " + body.motivo : ""}`;
      } else if (body.estado && body.estado !== "suspensa" && empresa.estado === "suspensa") {
        tipoAuditoria = "empresa_reativada";
        descAuditoria = `Empresa reactivada. Novo estado: ${body.estado}.`;
      } else if (body.dataExpiracao) {
        tipoAuditoria = "validade_alterada";
        descAuditoria = `Validade alterada para ${body.dataExpiracao}. ${body.motivo ? "Motivo: " + body.motivo : ""}`;
      } else if (body.planoId && body.planoId !== empresa.planoId) {
        tipoAuditoria = "plano_alterado";
        descAuditoria = `Plano alterado para ${body.planoId}.`;
      }

      const updated = await app.prisma.$transaction(async (tx) => {
        const emp = await tx.empresa.update({ where: { id: empresa.id }, data: dadosUpdate });
        if (tipoAuditoria) {
          await tx.auditoriaAdmin.create({
            data: { tipo: tipoAuditoria, descricao: descAuditoria, empresaId: empresa.id, adminId: request.user.sub },
          });
        }
        // Se renovação de validade, cria nova activação
        if (body.dataExpiracao) {
          await tx.activacao.create({
            data: {
              empresaId: empresa.id,
              planoId: body.planoId ?? empresa.planoId,
              dataInicio: new Date(),
              dataFim: new Date(body.dataExpiracao),
            },
          });
          await tx.auditoriaAdmin.create({
            data: { tipo: "acesso_renovado", descricao: `Acesso renovado até ${body.dataExpiracao}.`, empresaId: empresa.id, adminId: request.user.sub },
          });
        }
        return emp;
      });

      return updated;
    } catch (error) {
      return sendError(reply, error);
    }
  });

  // Apagar empresa
  app.delete<{ Params: { id: string } }>("/admin/empresas/:id", async (request, reply) => {
    try {
      const empresa = await app.prisma.empresa.findUnique({ where: { id: request.params.id } });
      if (!empresa) throw new AppError(404, "Empresa não encontrada.");
      // Os utilizadores têm onDelete: SetNull — apagá-los com a empresa evita contas órfãs
      // que continuariam a ocupar os emails.
      await app.prisma.$transaction([
        app.prisma.user.deleteMany({ where: { empresaId: empresa.id, isAdmin: false } }),
        app.prisma.empresa.delete({ where: { id: empresa.id } }),
      ]);
      return reply.status(204).send();
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
