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

function paraGramasOuMl(qtd: number, unidade: string) {
  return qtd * (UNIDADES[unidade] ?? 1);
}

function unidadeBase(unidade: string) {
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
  const itens = pedido.itens as ItemPedido[];

  for (const item of itens) {
    const produto = produtos.find((p) => p.id === item.produtoId);
    if (!produto) continue;

    const receita = (item.receitaAjustada ??
      (produto.receita as ItemReceita[])) as ItemReceita[];

    for (const r of receita) {
      const ing = ingredientes.find((i) => i.id === r.ingredienteId);
      if (!ing) continue;

      const baseReq = unidadeBase(r.unidade);
      const baseIng = unidadeBase(ing.unidade);
      let qtd = r.quantidade * item.quantidade;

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
  const itens = pedido.itens as ItemPedido[];

  for (const item of itens) {
    const produto = produtos.find((p) => p.id === item.produtoId);
    const mats = (produto?.materiaisNecessarios as ItemMaterial[] | null) ?? [];
    for (const m of mats) {
      mapa.set(
        m.materialId,
        (mapa.get(m.materialId) ?? 0) + m.quantidade * item.quantidade,
      );
    }
  }

  return mapa;
}
