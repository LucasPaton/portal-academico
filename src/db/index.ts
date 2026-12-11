import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { resolveDriver } from "./driver";
import * as schema from "./schema";

// postgres://… → postgres.js; ausente ou pglite:memory|pglite:<dir> → PGlite (sem Docker).
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

// `next build` importa este módulo sem banco: não tratar a fase de build como produção.
const building = process.env.NEXT_PHASE === "phase-production-build";
const driver = resolveDriver(process.env.DATABASE_URL, building ? undefined : process.env.NODE_ENV);

async function connect(): Promise<{ db: Db; migrate: (folder: string) => Promise<void> }> {
  if (driver.kind === "postgres") {
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    const d = drizzle(postgres(driver.url), { schema });
    return { db: d, migrate: (f) => migrate(d, { migrationsFolder: f }) };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const d = drizzle(new PGlite(driver.dir), { schema });
  return { db: d, migrate: (f) => migrate(d, { migrationsFolder: f }) };
}

const conn = await connect();

export const db: Db = conn.db;
export const runMigrations = conn.migrate;
