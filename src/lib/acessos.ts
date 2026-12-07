import { z } from "zod";

/** Telas (módulos) que podem ser atribuídas a cada utilizador. */
export const MODULOS = [
  "dashboard",
  "produtos",
  "clientes",
  "pedidos",
  "ingredientes",
  "calendario",
  "materiais",
  "perdas",
  "caixa",
  "contas-receber",
  "contas-pagar",
  "relatorios",
  "calculadora",
  "equipa",
] as const;

export type Modulo = (typeof MODULOS)[number];

export const moduloSchema = z.enum(MODULOS);

export type FlagsPlano = {
  temContasFinanceiras: boolean;
  temRelatoriosAvancados: boolean;
  temEquipa: boolean;
};

/** Módulos que dependem de uma funcionalidade do plano. */
const MODULO_PLANO: Partial<Record<Modulo, keyof FlagsPlano>> = {
  "contas-pagar": "temContasFinanceiras",
  "contas-receber": "temContasFinanceiras",
  relatorios: "temRelatoriosAvancados",
  equipa: "temEquipa",
};

type EmpresaPlano = { estado: string; plano: FlagsPlano | null } | null;

/** Módulos que o plano da empresa permite (durante o trial, todos). */
export function modulosDoPlano(empresa: EmpresaPlano): Modulo[] {
  if (!empresa) return [];
  if (empresa.estado === "trial") return [...MODULOS];
  return MODULOS.filter((m) => {
    const flag = MODULO_PLANO[m];
    return !flag || empresa.plano?.[flag] === true;
  });
}

/** Módulos efectivos do utilizador = (todos se administrador, senão os atribuídos) ∩ plano. */
export function acessosEfetivos(
  user: { isAdmin: boolean; perfil: string | null; acessos: string[] },
  empresa: EmpresaPlano,
): Modulo[] {
  if (user.isAdmin) return [];
  const doPlano = modulosDoPlano(empresa);
  if (user.perfil === "administrador") return doPlano;
  return doPlano.filter((m) => user.acessos.includes(m));
}

/**
 * Que módulos permitem escrever / ler cada recurso da API.
 * A leitura é mais ampla porque várias telas precisam de dados de outras
 * (ex.: criar um pedido exige ler clientes e produtos).
 */
export const RECURSOS = {
  clientes: {
    escrita: ["clientes", "pedidos"],
    leitura: ["clientes", "pedidos", "dashboard", "relatorios", "contas-receber", "calendario"],
  },
  produtos: {
    escrita: ["produtos"],
    leitura: ["produtos", "pedidos", "dashboard", "relatorios", "calculadora", "perdas"],
  },
  ingredientes: {
    escrita: ["ingredientes"],
    leitura: ["ingredientes", "produtos", "pedidos", "perdas", "calculadora", "dashboard", "relatorios"],
  },
  materiais: {
    escrita: ["materiais"],
    leitura: ["materiais", "produtos", "pedidos", "perdas", "calculadora", "dashboard"],
  },
  pedidos: {
    escrita: ["pedidos", "contas-receber"],
    leitura: ["pedidos", "dashboard", "calendario", "contas-receber", "clientes", "relatorios", "caixa"],
  },
  movimentos: {
    escrita: ["caixa", "pedidos", "contas-pagar", "contas-receber"],
    leitura: ["caixa", "dashboard", "relatorios", "pedidos", "contas-pagar", "contas-receber"],
  },
  "contas-pagar": {
    escrita: ["contas-pagar"],
    leitura: ["contas-pagar", "dashboard", "relatorios", "caixa"],
  },
  eventos: {
    escrita: ["calendario", "pedidos"],
    leitura: ["calendario", "dashboard", "pedidos"],
  },
  perdas: {
    escrita: ["perdas"],
    leitura: ["perdas", "dashboard", "relatorios"],
  },
  equipa: {
    escrita: ["equipa"],
    leitura: ["equipa"],
  },
} as const satisfies Record<string, { escrita: readonly Modulo[]; leitura: readonly Modulo[] }>;

export type Recurso = keyof typeof RECURSOS;

export function podeAceder(acessos: readonly string[], recurso: Recurso, escrita: boolean) {
  const necessarios: readonly Modulo[] = escrita ? RECURSOS[recurso].escrita : RECURSOS[recurso].leitura;
  return necessarios.some((m) => acessos.includes(m));
}
