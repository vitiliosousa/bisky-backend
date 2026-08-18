-- AlterTable
ALTER TABLE "Plano" ADD COLUMN     "temContasFinanceiras" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "temExportacao" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "temRelatoriosAvancados" BOOLEAN NOT NULL DEFAULT true;
