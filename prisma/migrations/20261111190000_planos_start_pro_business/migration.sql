-- Planos finais: Bisky Start (349) / Bisky Pro (549) / Bisky Business (899).
--
--   Start     operação + caixa + contas a pagar/receber
--   Pro       Start + relatórios avançados + exportação
--   Business  Pro + equipa (vários utilizadores com telas por pessoa)
--
-- Idempotente: pode ser executada em bases criadas pelo seed ("Bisky Start"/"Bisky Pro")
-- ou pelo init antigo ("Starter"/"Pro"/"Enterprise").

-- 1) Business: cria se não existir; se existir, garante as definições.
INSERT INTO "Plano" ("id", "nome", "descricao", "preco", "ativo",
                     "temContasFinanceiras", "temRelatoriosAvancados", "temExportacao", "temEquipa")
SELECT gen_random_uuid()::text, 'Bisky Business', 'Para equipas que trabalham juntas', 899, true,
       true, true, true, true
WHERE NOT EXISTS (SELECT 1 FROM "Plano" WHERE "nome" = 'Bisky Business');

UPDATE "Plano"
SET "descricao" = 'Para equipas que trabalham juntas',
    "preco" = 899,
    "ativo" = true,
    "temContasFinanceiras" = true,
    "temRelatoriosAvancados" = true,
    "temExportacao" = true,
    "temEquipa" = true
WHERE "nome" = 'Bisky Business';

-- 2) Empresas que hoje usam equipa não a podem perder: as que estão no Pro com mais de um
--    utilizador e as do antigo Enterprise passam para o Business.
--    (Feito antes de retirar a equipa do Pro.)
UPDATE "Empresa" e
SET "planoId" = (SELECT "id" FROM "Plano" WHERE "nome" = 'Bisky Business' LIMIT 1)
WHERE e."planoId" IN (SELECT "id" FROM "Plano" WHERE "nome" = 'Enterprise')
   OR (
        e."planoId" IN (SELECT "id" FROM "Plano" WHERE "nome" IN ('Bisky Pro', 'Pro'))
        AND (SELECT COUNT(*) FROM "User" u WHERE u."empresaId" = e."id") > 1
      );

-- 3) Start (inclui o antigo "Starter").
UPDATE "Plano"
SET "nome" = 'Bisky Start',
    "descricao" = 'Para organizar o dia a dia da confeitaria',
    "preco" = 349,
    "ativo" = true,
    "temContasFinanceiras" = true,
    "temRelatoriosAvancados" = false,
    "temExportacao" = false,
    "temEquipa" = false
WHERE "nome" IN ('Bisky Start', 'Starter');

-- 4) Pro: relatórios e exportação, sem equipa.
UPDATE "Plano"
SET "nome" = 'Bisky Pro',
    "descricao" = 'Para crescer com mais controlo financeiro',
    "preco" = 549,
    "ativo" = true,
    "temContasFinanceiras" = true,
    "temRelatoriosAvancados" = true,
    "temExportacao" = true,
    "temEquipa" = false
WHERE "nome" IN ('Bisky Pro', 'Pro');

-- 5) Enterprise deixa de existir: fica inactivo (o histórico de activações mantém a referência).
UPDATE "Plano" SET "ativo" = false WHERE "nome" = 'Enterprise';
