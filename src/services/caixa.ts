import type { Prisma } from "@prisma/client";

type Movimento = {
  empresaId: string;
  /** Sentido do dinheiro quando o total pago aumenta. */
  tipo: "entrada" | "saida";
  /** Total pago antes e depois da alteração. */
  antes: number;
  depois: number;
  descricao: string;
  data: string;
  categoria: string;
};

/**
 * Regista no caixa a diferença entre o total pago antes e depois. Se o total
 * diminuir (correcção), regista o movimento no sentido contrário.
 * Chamar sempre dentro da transacção que altera o pagamento.
 */
export async function registarNoCaixa(tx: Prisma.TransactionClient, m: Movimento) {
  const diferenca = Math.round((m.depois - m.antes) * 100) / 100;
  if (diferenca === 0) return;
  const contrario = m.tipo === "entrada" ? "saida" : "entrada";
  await tx.movimentoCaixa.create({
    data: {
      empresaId: m.empresaId,
      tipo: diferenca > 0 ? m.tipo : contrario,
      descricao: diferenca > 0 ? m.descricao : `Correcção — ${m.descricao}`,
      valor: Math.abs(diferenca),
      data: m.data,
      categoria: m.categoria,
    },
  });
}

/** Soma meses a uma data YYYY-MM-DD (mesma regra do frontend). */
export function maisMeses(iso: string, meses: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + meses);
  return d.toISOString().slice(0, 10);
}
