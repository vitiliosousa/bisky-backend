-- Dados da confeitaria usados pela calculadora de preço (0 = ainda não preenchido).
ALTER TABLE "Empresa"
  ADD COLUMN "ganhoMensal" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "despesasMensais" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "horasMensais" DOUBLE PRECISION NOT NULL DEFAULT 0;
