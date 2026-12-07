-- Versão de sessão: aumenta quando a senha muda e invalida os tokens anteriores.
ALTER TABLE "User" ADD COLUMN "tokenVersion" INTEGER NOT NULL DEFAULT 0;
