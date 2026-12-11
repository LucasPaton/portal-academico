import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: { tsconfigPaths: true },
  test: {
    // Postgres compartilhado: arquivos em série evitam migração/TRUNCATE concorrentes.
    fileParallelism: !/^postgres/.test(process.env.DATABASE_URL_TEST ?? ""),
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts?(x)"],
    // CI: Postgres real via DATABASE_URL_TEST; local: PGlite em memória.
    env: { DATABASE_URL: process.env.DATABASE_URL_TEST ?? "pglite:memory" },
    setupFiles: ["./vitest.setup.db.ts"],
    // Migração do PGlite no beforeAll pode passar de 10s com a máquina carregada.
    hookTimeout: 60_000,
  },
});
