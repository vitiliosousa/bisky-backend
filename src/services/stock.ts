import type { Prisma } from "@prisma/client";

/**
 * Baixas de stock feitas pela própria base de dados (quantidade = quantidade - x),
 * para que operações simultâneas não se anulem. Chamar dentro de uma transacção
 * e sempre por ordem de id, para evitar bloqueios cruzados.
 */

/** Retira só se houver saldo suficiente. Devolve false se não houver. */
export async function retirarIngrediente(tx: Prisma.TransactionClient, id: string, quantidade: number) {
  const linhas = await tx.$executeRaw`
    UPDATE "Ingrediente"
    SET "quantidadeAtual" = round(("quantidadeAtual" - ${quantidade}::float8)::numeric, 3)
    WHERE "id" = ${id} AND "quantidadeAtual" >= ${quantidade}::float8`;
  return linhas === 1;
}

/** Abate o que se perdeu, sem deixar o stock negativo. */
export async function abaterIngrediente(tx: Prisma.TransactionClient, id: string, quantidade: number) {
  await tx.$executeRaw`
    UPDATE "Ingrediente"
    SET "quantidadeAtual" = GREATEST(0, round(("quantidadeAtual" - ${quantidade}::float8)::numeric, 3))
    WHERE "id" = ${id}`;
}

export async function abaterMaterial(
  tx: Prisma.TransactionClient,
  empresaId: string,
  id: string,
  quantidade: number,
) {
  await tx.$executeRaw`
    UPDATE "Material"
    SET "quantidade" = GREATEST(0, round(("quantidade" - ${quantidade}::float8)::numeric, 3))
    WHERE "id" = ${id} AND "empresaId" = ${empresaId}`;
}

export function porId<T>(itens: Iterable<T>, id: (item: T) => string): T[] {
  return [...itens].sort((a, b) => id(a).localeCompare(id(b)));
}
