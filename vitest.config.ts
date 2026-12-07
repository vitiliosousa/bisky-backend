import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    // Os testes de API partilham a mesma base de dados: correm um ficheiro de cada vez.
    fileParallelism: false,
  },
});
