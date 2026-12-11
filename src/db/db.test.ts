import { sql } from "drizzle-orm";
import { db } from "@/db";
import { resetDb } from "@/db/test-utils";

type Res = { ok: number }[] | { rows: { ok: number }[] };

describe("db", () => {
  it("responde select 1", async () => {
    const res = (await db.execute(sql`select 1 as ok`)) as unknown as Res;
    expect(Number((Array.isArray(res) ? res : res.rows)[0].ok)).toBe(1);
  });

  it("resetDb funciona sem tabelas", async () => {
    await expect(resetDb()).resolves.toBeUndefined();
  });
});
