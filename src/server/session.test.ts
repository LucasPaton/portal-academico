import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db";
import { accounts, users } from "@/db/schema";
import { resetDb } from "@/db/test-utils";
import { assertDemoMode, auth } from "@/lib/auth";
import { changeOwnPassword } from "@/server/password";
import { userFromHeaders } from "@/server/session";

// Usuários de teste: insere user + account com o hasher do Better Auth (cadastro público está desligado).
async function makeUser(over: Partial<typeof users.$inferInsert> = {}, password = "senha-correta-1") {
  const ctx = await auth.$context;
  const id = crypto.randomUUID();
  await db.insert(users).values({ id, name: "Ana", email: "ana@teste.dev", role: "aluno", ...over });
  await db.insert(accounts).values({
    id: crypto.randomUUID(), accountId: id, providerId: "credential", userId: id,
    password: await ctx.password.hash(password),
  });
  return id;
}

beforeEach(resetDb);
afterEach(() => vi.unstubAllEnvs());

describe("autenticação", () => {
  it("login com senha certa cria sessão", async () => {
    await makeUser();
    const res = await auth.api.signInEmail({ body: { email: "ana@teste.dev", password: "senha-correta-1" } });
    expect(res.token).toBeTruthy();
  });

  it("login de usuário arquivado é recusado", async () => {
    await makeUser({ archivedAt: new Date() });
    await expect(
      auth.api.signInEmail({ body: { email: "ana@teste.dev", password: "senha-correta-1" } }),
    ).rejects.toThrow();
  });

  it("loginAsDemo falha quando DEMO_MODE não é true", async () => {
    vi.stubEnv("DEMO_MODE", "false");
    {
      expect(() => assertDemoMode()).toThrow();
      const { loginAsDemo } = await import("@/app/(auth)/login/actions");
      await expect(loginAsDemo("admin")).rejects.toThrow();
    }
  });

  it("sessão demo sem senha para conta existente; ausente retorna ok=false", async () => {
    vi.stubEnv("DEMO_MODE", "true");
    const demo = (auth.api as unknown as {
      demoSignIn: (o: { body: { email: string }; returnHeaders: true }) => Promise<{ headers: Headers; response: { ok: boolean } }>;
    }).demoSignIn;
    expect((await demo({ body: { email: "admin@demo.portal" }, returnHeaders: true })).response.ok).toBe(false);
    await makeUser({ email: "admin@demo.portal", role: "admin" });
    const r = await demo({ body: { email: "admin@demo.portal" }, returnHeaders: true });
    expect(r.response.ok).toBe(true);
    expect(r.headers.getSetCookie().join()).toContain("session_token");
  });

  it("usuário arquivado com sessão viva deixa de ser reconhecido", async () => {
    const id = await makeUser();
    const { headers } = await auth.api.signInEmail({
      body: { email: "ana@teste.dev", password: "senha-correta-1" },
      returnHeaders: true,
    });
    const h = new Headers({ cookie: headers.getSetCookie().map((c) => c.split(";")[0]).join("; ") });
    expect((await userFromHeaders(h))?.id).toBe(id);
    await db.update(users).set({ archivedAt: new Date() }).where(eq(users.id, id));
    expect(await userFromHeaders(h)).toBeNull();
  });

  it("sessão demo de usuário arquivado falha sem lançar", async () => {
    vi.stubEnv("DEMO_MODE", "true");
    await makeUser({ email: "admin@demo.portal", role: "admin", archivedAt: new Date() });
    const demo = (auth.api as unknown as {
      demoSignIn: (o: { body: { email: string } }) => Promise<{ ok: boolean }>;
    }).demoSignIn;
    expect((await demo({ body: { email: "admin@demo.portal" } })).ok).toBe(false);
  });

  it("trocar senha limpa mustChangePassword", async () => {
    const id = await makeUser({ mustChangePassword: true });
    const { headers } = await auth.api.signInEmail({
      body: { email: "ana@teste.dev", password: "senha-correta-1" },
      returnHeaders: true,
    });
    const cookie = headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
    await changeOwnPassword(new Headers({ cookie }), "senha-correta-1", "nova-senha-123");
    const [u] = await db.select().from(users).where(eq(users.id, id));
    expect(u.mustChangePassword).toBe(false);
    await expect(
      auth.api.signInEmail({ body: { email: "ana@teste.dev", password: "nova-senha-123" } }),
    ).resolves.toBeTruthy();
  });
});
