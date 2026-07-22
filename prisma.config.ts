import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // Fallback só para `prisma generate` no CI; em runtime usa DATABASE_URL real.
    url: process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/bisky",
  },
});
