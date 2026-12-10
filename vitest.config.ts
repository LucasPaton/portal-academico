import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts?(x)"],
    // CI: Postgres real via DATABASE_URL_TEST; local: PGlite em memória.
    env: { DATABASE_URL: process.env.DATABASE_URL_TEST ?? "pglite:memory" },
    setupFiles: ["./vitest.setup.db.ts"],
  },
});
