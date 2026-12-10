import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { nextCookies } from "better-auth/next-js";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { accounts, sessions, users, verifications } from "@/db/schema";

/** Contas de demonstração criadas pelo seed (Task 8). */
export const DEMO_EMAILS = {
  admin: "admin@demo.portal",
  professor: "professor@demo.portal",
  aluno: "aluno@demo.portal",
} as const;

/** Lança se o modo demonstração não estiver ligado. */
export function assertDemoMode(): void {
  if (process.env.DEMO_MODE !== "true") throw new Error("Modo de demonstração desativado");
}

// Endpoint só de servidor (sem path => não exposto por HTTP): sessão sem senha para conta demo.
const demoSignIn = createAuthEndpoint({ method: "POST" }, async (ctx) => {
  assertDemoMode();
  const email = (ctx.body as { email?: string } | undefined)?.email;
  const user = email ? await ctx.context.internalAdapter.findUserByEmail(email) : null;
  if (!user) return ctx.json({ ok: false as const });
  const session = await ctx.context.internalAdapter.createSession(user.user.id).catch(() => null);
  if (!session) return ctx.json({ ok: false as const }); // ex.: usuário arquivado (hook recusou)
  await setSessionCookie(ctx, { session, user: user.user });
  return ctx.json({ ok: true as const });
});

export const auth = betterAuth({
  // `next build` importa este módulo sem segredo: valor fictício só nessa fase; em runtime exige BETTER_AUTH_SECRET.
  secret: process.env.BETTER_AUTH_SECRET ?? (process.env.NEXT_PHASE === "phase-production-build" ? "build-only-secret-not-used-at-runtime" : undefined),
  baseURL: process.env.BETTER_AUTH_URL ?? (process.env.NEXT_PHASE === "phase-production-build" ? "http://localhost:3000" : undefined),
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: { user: users, session: sessions, account: accounts, verification: verifications },
  }),
  // Cadastro público desligado: contas são criadas por admin (Task 7) e seed (Task 8).
  emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 8 },
  user: {
    additionalFields: {
      role: { type: "string", required: true, input: false },
      archivedAt: { type: "date", required: false, input: false },
      mustChangePassword: { type: "boolean", required: false, defaultValue: false, input: false },
    },
  },
  databaseHooks: {
    session: {
      create: {
        // Usuário arquivado não consegue abrir sessão.
        before: async (session) => {
          const [u] = await db.select({ a: users.archivedAt }).from(users).where(eq(users.id, session.userId));
          return u && !u.a ? { data: session } : false;
        },
      },
    },
  },
  plugins: [
    { id: "demo", endpoints: { demoSignIn } },
    nextCookies(), // por último
  ],
});
