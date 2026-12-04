import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Todos os arquivos de teste usam o MESMO banco de teste, então rodam um por vez.
    fileParallelism: false,
    globalSetup: ["tests/global-setup.ts"],
    testTimeout: 30_000,
  },
});
