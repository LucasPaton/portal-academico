"use server";

import { APIError } from "better-auth/api";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { checkLimit, clearLimit, recordFailure } from "@/server/rate-limit";
import { assertDemoMode, auth, DEMO_EMAILS } from "@/lib/auth";

export type FormState = { error?: string };

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const h = await headers();
  const email = String(form.get("email") ?? "");
  const key = `${(h.get("x-forwarded-for") ?? "local").split(",")[0].trim()}|${email.toLowerCase()}`;
  if (!checkLimit(key)) return { error: "Muitas tentativas. Tente novamente em alguns minutos." };
  try {
    await auth.api.signInEmail({ body: { email, password: String(form.get("password") ?? "") }, headers: h });
    clearLimit(key);
  } catch (e) {
    // Mensagem única: não revela se o e-mail existe.
    if (e instanceof APIError) {
      recordFailure(key);
      return { error: "E-mail ou senha inválidos" };
    }
    throw e;
  }
  redirect("/");
}

export async function loginAsDemo(role: keyof typeof DEMO_EMAILS): Promise<FormState> {
  assertDemoMode();
  if (!Object.hasOwn(DEMO_EMAILS, role)) return { error: "Conta de demonstração não encontrada — rode o seed" };
  const res = await (auth.api as unknown as {
    demoSignIn: (o: { body: { email: string }; headers: Headers }) => Promise<{ ok: boolean }>;
  }).demoSignIn({ body: { email: DEMO_EMAILS[role] }, headers: await headers() });
  if (!res.ok) return { error: "Conta de demonstração não encontrada — rode o seed" };
  redirect("/");
}
