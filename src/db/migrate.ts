import { existsSync } from "node:fs";
import { runMigrations } from "./index";

const folder = "drizzle";

// Sem migrações geradas ainda (pasta sem journal) não há o que aplicar.
if (existsSync(`${folder}/meta/_journal.json`)) {
  await runMigrations(folder);
  console.log("migrações aplicadas");
} else {
  console.log("nenhuma migração para aplicar");
}
process.exit(0);
