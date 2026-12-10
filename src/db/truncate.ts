import { sql } from "drizzle-orm";
import { db } from "./index";

type Rows = { tablename: string }[] | { rows: { tablename: string }[] };

/** Esvazia todas as tabelas do schema public (CASCADE). Sem tabelas, não faz nada. */
export async function resetDb(): Promise<void> {
  const res = (await db.execute(
    sql`select tablename from pg_tables where schemaname = 'public'`,
  )) as unknown as Rows;
  const names = (Array.isArray(res) ? res : res.rows).map((r) => `"${r.tablename}"`);
  if (names.length) await db.execute(sql.raw(`truncate ${names.join(", ")} restart identity cascade`));
}
