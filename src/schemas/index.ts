import { z } from "zod";
import { moduloSchema } from "../lib/acessos.js";

export const unidadeSchema = z.enum(["kg", "g", "l", "ml", "un"]);
export const estadoPedidoSchema = z.enum([
  "pendente",
  "em_producao",
  "pronto",
  "entregue",
  "cancelado",
]);
export const tipoEventoSchema = z.enum([
  "pedido",
  "casamento",
  "festa",
  "aniversario",
]);

/** Regra única para qualquer senha nova. O login continua a aceitar as antigas. */
export const novaSenhaSchema = z.string().min(8, "A senha deve ter pelo menos 8 caracteres.");

const naoNegativo = z.number().min(0, "Os valores não podem ser negativos.");

export const alterarSenhaSchema = z.object({
  senhaAtual: z.string().min(1, "Indique a senha actual."),
  novaSenha: novaSenhaSchema,
});

export const registerSchema = z.object({
  email: z.email(),
  password: novaSenhaSchema,
  nome: z.string().min(1).optional(),
});

export const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
});

export const credenciaisSchema = z.object({
  senhaAtual: z.string().min(1),
  novaSenha: novaSenhaSchema,
  novoEmail: z.email().optional(),
});

export const profileSchema = z.object({
  nome: z.string().min(1),
  telefone: z.string().optional(),
  endereco: z.string().optional(),
  bio: z.string().optional(),
  papel: z.string().optional(),
  negocio: z.string().optional(),
  valorHora: z.number().min(0).optional(),
  taxaCustoIndireto: z.number().min(0).max(100).optional(),
});

export const precificacaoSchema = z.object({
  ganhoMensal: naoNegativo,
  despesasMensais: naoNegativo,
  horasMensais: z
    .number()
    .positive("Indique quantas horas trabalha por mês.")
    .max(744, "Um mês não tem tantas horas."),
});

export const clienteSchema = z.object({
  nome: z.string().min(1),
  telefone: z.string().optional(),
  endereco: z.string().optional(),
});

export const ingredienteSchema = z.object({
  nome: z.string().min(1),
  quantidadeAtual: naoNegativo,
  unidade: unidadeSchema,
  precoCompra: naoNegativo,
  quantidadeCompra: z.number().positive(),
  estoqueMinimo: naoNegativo,
});

/** Na edição, o stock e a compra omitidos ficam como estão. */
export const ingredienteEdicaoSchema = ingredienteSchema.partial({
  quantidadeAtual: true,
  precoCompra: true,
  quantidadeCompra: true,
});

export const compraSchema = z.object({
  quantidade: z.number().positive("Indique a quantidade comprada."),
  preco: z.number().positive("Indique o preço do lote."),
});

export const itemReceitaSchema = z.object({
  ingredienteId: z.string().min(1),
  quantidade: naoNegativo,
  unidade: unidadeSchema,
});

export const itemMaterialSchema = z.object({
  materialId: z.string().min(1),
  quantidade: naoNegativo,
});

export const produtoSchema = z.object({
  nome: z.string().min(1),
  categoria: z.string().min(1),
  preco: naoNegativo,
  receita: z.array(itemReceitaSchema).default([]),
  modoPreparo: z.array(z.string()).optional(),
  materiaisNecessarios: z.array(itemMaterialSchema).optional(),
  tempoPreparoHoras: z.number().min(0).optional(),
  rendimento: z.number().positive().optional(),
});

export const itemPedidoSchema = z.object({
  produtoId: z.string().min(1),
  quantidade: z.number().positive(),
  receitaAjustada: z.array(itemReceitaSchema).optional(),
  /** Custo de produção de 1 unidade no momento do pedido (histórico). */
  custoUnitario: z.number().min(0).optional(),
});

export const pedidoSchema = z.object({
  clienteId: z.string().min(1),
  itens: z.array(itemPedidoSchema).min(1),
  dataEntrega: z.string().min(1),
  hora: z.string().optional(),
  valor: z.number().min(0, "O valor não pode ser negativo."),
  pago: z.number().min(0, "O valor pago não pode ser negativo.").optional(),
  /** Data local do utilizador para o movimento de caixa gerado por um pagamento. */
  dataPagamento: z.iso.date().optional(),
  estado: estadoPedidoSchema.optional(),
  estoqueConsumido: z.boolean().optional(),
});

export const movimentoSchema = z.object({
  tipo: z.enum(["entrada", "saida"]),
  descricao: z.string().min(1),
  valor: z.number().positive(),
  data: z.string().min(1),
  categoria: z.string().min(1),
});

export const contaPagarSchema = z.object({
  fornecedor: z.string().min(1),
  descricao: z.string().optional(),
  valor: z.number().positive(),
  vencimento: z.string().min(1),
  paga: z.boolean().optional(),
  dataPagamento: z.iso.date().optional(),
  recorrente: z.boolean().optional(),
});

export const eventoSchema = z.object({
  titulo: z.string().min(1),
  data: z.string().min(1),
  hora: z.string().optional(),
  tipo: tipoEventoSchema,
  pedidoId: z.string().optional(),
});

export const tipoPerdaSchema = z.enum(["ingrediente", "produto"]);

export const perdaSchema = z
  .object({
    tipo: tipoPerdaSchema.default("ingrediente"),
    ingredienteId: z.string().min(1).optional(),
    produtoId: z.string().min(1).optional(),
    quantidade: z.number().positive(),
    motivo: z.string().min(1),
    data: z.string().min(1),
  })
  .superRefine((v, ctx) => {
    if (v.tipo === "ingrediente" && !v.ingredienteId) {
      ctx.addIssue({
        code: "custom",
        message: "Ingrediente obrigatório.",
        path: ["ingredienteId"],
      });
    }
    if (v.tipo === "produto" && !v.produtoId) {
      ctx.addIssue({
        code: "custom",
        message: "Produto obrigatório.",
        path: ["produtoId"],
      });
    }
  });

export const perfilUtilizadorSchema = z.enum(["administrador", "gerente", "funcionario", "caixa"]);

export const criarMembroSchema = z.object({
  email: z.email(),
  password: novaSenhaSchema,
  nome: z.string().min(1),
  perfil: perfilUtilizadorSchema.optional(),
  /** Telas a que o membro terá acesso (ignorado para o perfil "administrador"). */
  acessos: z.array(moduloSchema).optional(),
});

export const alterarMembroSchema = z.object({
  perfil: perfilUtilizadorSchema.optional(),
  bloqueado: z.boolean().optional(),
  novaSenha: novaSenhaSchema.optional(),
  acessos: z.array(moduloSchema).optional(),
});

export const materialSchema = z.object({
  nome: z.string().min(1),
  categoria: z.string().min(1),
  quantidade: naoNegativo,
  unidade: z.string().min(1),
  precoUnitario: naoNegativo,
  estoqueMinimo: naoNegativo,
});
