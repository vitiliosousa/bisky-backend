import { describe, expect, it } from "vitest";
import { consumoDoPedido, consumoMateriais, unidadeBase } from "../../src/services/consumo.js";

const ingredientes = [
  { id: "farinha", nome: "Farinha", unidade: "kg", quantidadeAtual: 10 },
  { id: "leite", nome: "Leite", unidade: "l", quantidadeAtual: 10 },
  { id: "ovos", nome: "Ovos", unidade: "un", quantidadeAtual: 30 },
];

const bolo = {
  id: "bolo",
  rendimento: 1,
  receita: [
    { ingredienteId: "farinha", quantidade: 500, unidade: "g" },
    { ingredienteId: "leite", quantidade: 250, unidade: "ml" },
    { ingredienteId: "ovos", quantidade: 3, unidade: "un" },
  ],
  materiaisNecessarios: [{ materialId: "caixa", quantidade: 1 }],
};

describe("unidadeBase", () => {
  it("agrupa massa, volume e unidades", () => {
    expect(unidadeBase("kg")).toBe("g");
    expect(unidadeBase("g")).toBe("g");
    expect(unidadeBase("l")).toBe("ml");
    expect(unidadeBase("ml")).toBe("ml");
    expect(unidadeBase("un")).toBe("un");
  });
});

describe("consumoDoPedido", () => {
  it("converte a unidade da receita para a do ingrediente e multiplica pela quantidade", () => {
    const c = consumoDoPedido({ itens: [{ produtoId: "bolo", quantidade: 2 }] }, [bolo], ingredientes);
    const por = Object.fromEntries(c.map((l) => [l.ingredienteId, l.quantidade]));
    expect(por.farinha).toBeCloseTo(1); // 2 × 500 g = 1 kg
    expect(por.leite).toBeCloseTo(0.5); // 2 × 250 ml = 0,5 l
    expect(por.ovos).toBe(6);
  });

  it("divide pelo rendimento (a receita é do lote)", () => {
    const lote = { ...bolo, rendimento: 10 };
    const c = consumoDoPedido({ itens: [{ produtoId: "bolo", quantidade: 5 }] }, [lote], ingredientes);
    expect(c.find((l) => l.ingredienteId === "farinha")!.quantidade).toBeCloseTo(0.25);
  });

  it("rendimento em falta ou inválido conta como 1", () => {
    for (const rendimento of [undefined, null, 0, -3]) {
      const p = { ...bolo, rendimento: rendimento as number | null | undefined };
      const c = consumoDoPedido({ itens: [{ produtoId: "bolo", quantidade: 1 }] }, [p], ingredientes);
      expect(c.find((l) => l.ingredienteId === "farinha")!.quantidade).toBeCloseTo(0.5);
    }
  });

  it("usa a receita ajustada do item quando existe", () => {
    const c = consumoDoPedido(
      {
        itens: [
          {
            produtoId: "bolo",
            quantidade: 1,
            receitaAjustada: [{ ingredienteId: "farinha", quantidade: 1, unidade: "kg" }],
          },
        ],
      },
      [bolo],
      ingredientes,
    );
    expect(c).toHaveLength(1);
    expect(c[0].quantidade).toBeCloseTo(1);
  });

  it("ignora unidades de famílias diferentes (g contra l)", () => {
    const errado = { ...bolo, receita: [{ ingredienteId: "leite", quantidade: 500, unidade: "g" }] };
    expect(consumoDoPedido({ itens: [{ produtoId: "bolo", quantidade: 1 }] }, [errado], ingredientes)).toEqual([]);
  });

  it("soma o mesmo ingrediente de vários itens e ignora produtos desconhecidos", () => {
    const c = consumoDoPedido(
      {
        itens: [
          { produtoId: "bolo", quantidade: 1 },
          { produtoId: "bolo", quantidade: 1 },
          { produtoId: "nao-existe", quantidade: 9 },
        ],
      },
      [bolo],
      ingredientes,
    );
    expect(c.find((l) => l.ingredienteId === "farinha")!.quantidade).toBeCloseTo(1);
  });

  it("aceita itens e receita guardados como string JSON", () => {
    const comoString = { ...bolo, receita: JSON.stringify(bolo.receita) };
    const c = consumoDoPedido(
      { itens: JSON.stringify([{ produtoId: "bolo", quantidade: 1 }]) },
      [comoString],
      ingredientes,
    );
    expect(c.find((l) => l.ingredienteId === "farinha")!.quantidade).toBeCloseTo(0.5);
  });
});

describe("consumoMateriais", () => {
  it("multiplica os materiais pela quantidade e não divide pelo rendimento", () => {
    const m = consumoMateriais({ itens: [{ produtoId: "bolo", quantidade: 3 }] }, [{ ...bolo, rendimento: 10 }]);
    expect(m.get("caixa")).toBe(3);
  });
});
