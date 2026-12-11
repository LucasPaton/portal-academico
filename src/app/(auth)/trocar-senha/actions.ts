"use server";

import { APIError } from "better-auth/api";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import type { FormState } from "../login/actions";
import { changeOwnPassword } from "@/server/password";

export async function trocarSenha(_: FormState, form: FormData): Promise<FormState> {
  const atual = String(form.get("atual") ?? "");
  const nova = String(form.get("nova") ?? "");
  if (nova.length < 8) return { error: "A nova senha deve ter ao menos 8 caracteres" };
  if (nova !== form.get("confirmacao")) return { error: "A confirmação não confere" };
  try {
    await changeOwnPassword(await headers(), atual, nova);
  } catch (e) {
    if (e instanceof APIError) return { error: "Senha atual incorreta" };
    throw e;
  }
  redirect("/");
}
