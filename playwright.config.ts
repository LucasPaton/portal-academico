import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 3100);
const env = {
  DEMO_MODE: "true",
  DATABASE_URL: process.env.DATABASE_URL_E2E ?? "pglite:./.pglite-e2e",
  BETTER_AUTH_SECRET: "segredo-somente-para-e2e-0123456789",
  BETTER_AUTH_URL: `http://localhost:${port}`,
};

export default defineConfig({
  testDir: "e2e",
  workers: 1,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: env.BETTER_AUTH_URL, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // PGlite em disco é de um processo só: migra e semeia (processos que saem) antes de subir o servidor.
  webServer: {
    command: "pnpm db:migrate && pnpm db:seed --force && pnpm build && pnpm start -p " + port,
    url: `${env.BETTER_AUTH_URL}/login`,
    env,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
  },
});
