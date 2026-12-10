import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

// postgres://… → postgres.js; ausente ou pglite:memory|pglite:<dir> → PGlite (sem Docker).
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const url = process.env.DATABASE_URL;
const isPostgres = !!url && /^postgres(ql)?:\/\//.test(url);

async function connect(): Promise<{ db: Db; migrate: (folder: string) => Promise<void> }> {
  if (isPostgres) {
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    const d = drizzle(postgres(url!), { schema });
    return { db: d, migrate: (f) => migrate(d, { migrationsFolder: f }) };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dir = url?.replace(/^pglite:/, "") || "memory";
  const d = drizzle(new PGlite(dir === "memory" ? undefined : dir), { schema });
  return { db: d, migrate: (f) => migrate(d, { migrationsFolder: f }) };
}

const conn = await connect();

export const db: Db = conn.db;
export const runMigrations = conn.migrate;
