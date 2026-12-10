import { existsSync } from "node:fs";
import { beforeAll } from "vitest";
import { runMigrations } from "@/db";

// PGlite em memória vive por processo de teste, então migramos aqui (e não em globalSetup).
beforeAll(async () => {
  if (existsSync("drizzle/meta/_journal.json")) await runMigrations("drizzle");
});
