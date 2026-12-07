type ItemReceita = {
  ingredienteId: string;
  quantidade: number;
  unidade: string;
};

type ItemPedido = {
  produtoId: string;
  quantidade: number;
  receitaAjustada?: ItemReceita[];
};

type ItemMaterial = {
  materialId: string;
  quantidade: number;
};

type PedidoLike = {
  itens: unknown;
};

type ProdutoLike = {
  id: string;
  receita: unknown;
  materiaisNecessarios?: unknown;
  /** Unidades que a receita rende (a receita é para o lote inteiro). */
  rendimento?: number | null;
};

type IngredienteLike = {
  id: string;
  nome: string;
  unidade: string;
  quantidadeAtual: number;
};

const UNIDADES: Record<string, number> = {
  kg: 1000,
  g: 1,
  l: 1000,
  ml: 1,
  un: 1,
};

function asArray<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function paraGramasOuMl(qtd: number, unidade: string) {
  return qtd * (UNIDADES[unidade] ?? 1);
}

export function unidadeBase(unidade: string) {
  if (unidade === "kg" || unidade === "g") return "g";
  if (unidade === "l" || unidade === "ml") return "ml";
  return "un";
}

export type ConsumoLinha = {
  ingredienteId: string;
  nome: string;
  quantidade: number;
  unidade: string;
};

export function consumoDoPedido(
  pedido: PedidoLike,
  produtos: ProdutoLike[],
  ingredientes: IngredienteLike[],
): ConsumoLinha[] {
  const mapa = new Map<string, ConsumoLinha>();
  const itens = asArray<ItemPedido>(pedido.itens);

  for (const item of itens) {
    const produto = produtos.find((p) => p.id === item.produtoId);
    if (!produto) continue;

    const receita = asArray<ItemReceita>(
      item.receitaAjustada ?? produto.receita,
    );
    const rendimento = produto.rendimento && produto.rendimento > 0 ? produto.rendimento : 1;

    for (const r of receita) {
      const ing = ingredientes.find((i) => i.id === r.ingredienteId);
      if (!ing) continue;

      const baseReq = unidadeBase(r.unidade);
      const baseIng = unidadeBase(ing.unidade);
      let qtd = (r.quantidade * item.quantidade) / rendimento;

      if (baseReq === baseIng) {
        qtd = paraGramasOuMl(qtd, r.unidade) / (UNIDADES[ing.unidade] ?? 1);
      } else if (baseReq === "un" && baseIng === "un") {
        // ok
      } else {
        continue;
      }

      const prev = mapa.get(ing.id);
      if (prev) {
        prev.quantidade += qtd;
      } else {
        mapa.set(ing.id, {
          ingredienteId: ing.id,
          nome: ing.nome,
          quantidade: qtd,
          unidade: ing.unidade,
        });
      }
    }
  }

  return [...mapa.values()];
}

export function consumoMateriais(
  pedido: PedidoLike,
  produtos: ProdutoLike[],
): Map<string, number> {
  const mapa = new Map<string, number>();
  const itens = asArray<ItemPedido>(pedido.itens);

  for (const item of itens) {
    const produto = produtos.find((p) => p.id === item.produtoId);
    const mats = asArray<ItemMaterial>(produto?.materiaisNecessarios);
    for (const m of mats) {
      mapa.set(
        m.materialId,
        (mapa.get(m.materialId) ?? 0) + m.quantidade * item.quantidade,
      );
    }
  }

  return mapa;
}
