-- AlterTable
ALTER TABLE "User" ADD COLUMN     "acessos" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;

-- Utilizadores existentes que não são administradores mantêm o acesso que já tinham (todas as telas).
UPDATE "User"
SET "acessos" = ARRAY[
  'dashboard','produtos','clientes','pedidos','ingredientes','calendario','materiais','perdas',
  'caixa','contas-receber','contas-pagar','relatorios','calculadora','equipa'
]
WHERE "isAdmin" = false AND "perfil" <> 'administrador';

-- O admin do sistema criado com a senha por omissão deve trocá-la no primeiro login.
UPDATE "User" SET "mustChangePassword" = true WHERE "isAdmin" = true AND "email" = 'admin@bisky.co';
