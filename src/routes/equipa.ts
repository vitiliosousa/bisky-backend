import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { hashPassword } from "../lib/crypto.js";
import { AppError, sendError } from "../lib/http.js";
import { alterarMembroSchema, criarMembroSchema } from "../schemas/index.js";

const PERFIS_GESTAO = ["administrador", "gerente"] as const;

function podeGerirEquipa(request: FastifyRequest) {
  return (
    !!request.user.empresaId &&
    request.user.perfil !== null &&
    (PERFIS_GESTAO as readonly string[]).includes(request.user.perfil)
  );
}

async function gestorGuard(request: FastifyRequest, reply: FastifyReply) {
  if (!podeGerirEquipa(request)) {
    return reply.status(403).send({ error: "Apenas administradores e gerentes podem gerir a equipa." });
  }
}

/** Valida as telas atribuídas: não vazias e limitadas às que quem atribui também tem (e o plano permite). */
function validarAcessos(request: FastifyRequest, perfil: string, acessos: string[] | undefined): string[] {
  if (perfil === "administrador") return [];
  if (!acessos || acessos.length === 0) {
    throw new AppError(400, "Selecione pelo menos uma tela para este utilizador.");
  }
  const unicos = [...new Set(acessos)];
  if (unicos.some((a) => !request.acessos.includes(a))) {
    throw new AppError(403, "Não pode atribuir telas a que você próprio não tem acesso (ou que o plano não inclui).");
  }
  return unicos;
}

function soAdministrador(request: FastifyRequest) {
  if (request.user.perfil !== "administrador") {
    throw new AppError(403, "Apenas um administrador pode criar ou alterar outros administradores.");
  }
}

function membroResponse(u: { id: string; email: string; perfil: string; bloqueado: boolean; ultimoAcesso: Date | null; acessos: string[]; profile: { nome: string } | null }, eu: boolean) {
  return {
    id: u.id,
    email: u.email,
    nome: u.profile?.nome ?? u.email,
    perfil: u.perfil,
    bloqueado: u.bloqueado,
    ultimoAcesso: u.ultimoAcesso,
    acessos: u.acessos,
    eu,
  };
}

async function requireEquipa(app: FastifyInstance, empresaId: string) {
  const empresa = await app.prisma.empresa.findUnique({ where: { id: empresaId }, include: { plano: true } });
  // Durante o trial há acesso total, independentemente do plano associado.
  const temAcesso = empresa?.estado === "trial" || empresa?.plano.temEquipa;
  if (!temAcesso) {
    throw new AppError(403, "A gestão de equipa é exclusiva do plano Bisky Business.");
  }
}

export async function equipaRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);
  app.addHook("onRequest", app.acesso("equipa"));

  // Listar a equipa da própria empresa (qualquer membro autenticado pode ver)
  app.get("/api/equipa", async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      await requireEquipa(app, empresaId);

      const [membros, empresa] = await Promise.all([
        app.prisma.user.findMany({
          where: { empresaId },
          include: { profile: true },
          orderBy: { createdAt: "asc" },
        }),
        app.prisma.empresa.findUnique({ where: { id: empresaId }, include: { plano: true } }),
      ]);

      return {
        membros: membros.map((u) => membroResponse(u, u.id === request.user.sub)),
      };
    } catch (error) {
      return sendError(reply, error);
    }
  });

  // Convidar (criar) um novo membro na própria empresa
  app.post("/api/equipa", { onRequest: [app.authenticate, gestorGuard] }, async (request, reply) => {
    try {
      const empresaId = request.user.empresaId;
      if (!empresaId) throw new AppError(403, "Sem empresa associada.");
      await requireEquipa(app, empresaId);
      const body = criarMembroSchema.parse(request.body);

      const empresa = await app.prisma.empresa.findUnique({ where: { id: empresaId }, include: { plano: true } });
      if (!empresa) throw new AppError(404, "Empresa não encontrada.");

      const emailExiste = await app.prisma.user.findUnique({ where: { email: body.email.toLowerCase() } });
      if (emailExiste) throw new AppError(409, "Já existe um utilizador com este email.");

      const perfil = body.perfil ?? "funcionario";
      if (perfil === "administrador") soAdministrador(request);
      const acessos = validarAcessos(request, perfil, body.acessos);

      const passwordHash = await hashPassword(body.password);
      const user = await app.prisma.user.create({
        data: {
          email: body.email.toLowerCase().trim(),
          passwordHash,
          empresaId,
          perfil,
          acessos,
          profile: { create: { nome: body.nome.trim() } },
        },
        include: { profile: true },
      });

      return reply.status(201).send(membroResponse(user, false));
    } catch (error) {
      return sendError(reply, error);
    }
  });

  // Alterar um membro (perfil, bloqueado, nova senha)
  app.patch<{ Params: { id: string } }>(
    "/api/equipa/:id",
    { onRequest: [app.authenticate, gestorGuard] },
    async (request, reply) => {
      try {
        const empresaId = request.user.empresaId;
        if (!empresaId) throw new AppError(403, "Sem empresa associada.");
        await requireEquipa(app, empresaId);
        if (request.params.id === request.user.sub) {
          throw new AppError(400, "Não pode alterar o seu próprio acesso por aqui — use o Perfil.");
        }

        const membro = await app.prisma.user.findFirst({ where: { id: request.params.id, empresaId } });
        if (!membro) throw new AppError(404, "Membro não encontrado.");

        const body = alterarMembroSchema.parse(request.body);
        const dadosUpdate: { perfil?: typeof body.perfil; bloqueado?: boolean; passwordHash?: string; tokenVersion?: { increment: number }; acessos?: string[] } = {};
        if (membro.perfil === "administrador" || body.perfil === "administrador") soAdministrador(request);
        const perfilFinal = body.perfil ?? membro.perfil;
        if (body.perfil) dadosUpdate.perfil = body.perfil;
        if (perfilFinal === "administrador") {
          dadosUpdate.acessos = [];
        } else if (body.acessos !== undefined) {
          dadosUpdate.acessos = validarAcessos(request, perfilFinal, body.acessos);
        } else if (body.perfil && membro.perfil === "administrador" && membro.acessos.length === 0) {
          throw new AppError(400, "Selecione as telas deste utilizador ao deixar de ser administrador.");
        }
        if (body.bloqueado !== undefined) dadosUpdate.bloqueado = body.bloqueado;
        if (body.novaSenha) {
          dadosUpdate.passwordHash = await hashPassword(body.novaSenha);
          dadosUpdate.tokenVersion = { increment: 1 };
        }

        const updated = await app.prisma.user.update({
          where: { id: membro.id },
          data: dadosUpdate,
          include: { profile: true },
        });

        return membroResponse(updated, false);
      } catch (error) {
        return sendError(reply, error);
      }
    },
  );

  // Remover um membro da empresa
  app.delete<{ Params: { id: string } }>(
    "/api/equipa/:id",
    { onRequest: [app.authenticate, gestorGuard] },
    async (request, reply) => {
      try {
        const empresaId = request.user.empresaId;
        if (!empresaId) throw new AppError(403, "Sem empresa associada.");
        await requireEquipa(app, empresaId);
        if (request.params.id === request.user.sub) {
          throw new AppError(400, "Não pode remover-se a si próprio.");
        }

        const membro = await app.prisma.user.findFirst({ where: { id: request.params.id, empresaId } });
        if (!membro) throw new AppError(404, "Membro não encontrado.");

        await app.prisma.user.delete({ where: { id: membro.id } });
        return reply.status(204).send();
      } catch (error) {
        return sendError(reply, error);
      }
    },
  );
}
