import { z } from "zod";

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

export const registerSchema = z.object({
  email: z.email(),
  password: z.string().min(6),
  nome: z.string().min(1).optional(),
});

export const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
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

export const clienteSchema = z.object({
  nome: z.string().min(1),
  telefone: z.string().optional(),
  endereco: z.string().optional(),
});

export const ingredienteSchema = z.object({
  nome: z.string().min(1),
  quantidadeAtual: z.number(),
  unidade: unidadeSchema,
  precoCompra: z.number(),
  quantidadeCompra: z.number().positive(),
  estoqueMinimo: z.number(),
});

export const itemReceitaSchema = z.object({
  ingredienteId: z.string().min(1),
  quantidade: z.number(),
  unidade: unidadeSchema,
});

export const itemMaterialSchema = z.object({
  materialId: z.string().min(1),
  quantidade: z.number(),
});

export const produtoSchema = z.object({
  nome: z.string().min(1),
  categoria: z.string().min(1),
  preco: z.number(),
  receita: z.array(itemReceitaSchema).default([]),
  modoPreparo: z.array(z.string()).optional(),
  materiaisNecessarios: z.array(itemMaterialSchema).optional(),
  tempoPreparoHoras: z.number().min(0).optional(),
});

export const itemPedidoSchema = z.object({
  produtoId: z.string().min(1),
  quantidade: z.number().positive(),
  receitaAjustada: z.array(itemReceitaSchema).optional(),
});

export const pedidoSchema = z.object({
  clienteId: z.string().min(1),
  itens: z.array(itemPedidoSchema).min(1),
  dataEntrega: z.string().min(1),
  hora: z.string().optional(),
  valor: z.number(),
  pago: z.number().optional(),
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
  password: z.string().min(6),
  nome: z.string().min(1),
  perfil: perfilUtilizadorSchema.optional(),
});

export const alterarMembroSchema = z.object({
  perfil: perfilUtilizadorSchema.optional(),
  bloqueado: z.boolean().optional(),
  novaSenha: z.string().min(6).optional(),
});

export const materialSchema = z.object({
  nome: z.string().min(1),
  categoria: z.string().min(1),
  quantidade: z.number(),
  unidade: z.string().min(1),
  precoUnitario: z.number(),
  estoqueMinimo: z.number(),
});
