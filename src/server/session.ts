import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

export type Role = "admin" | "professor" | "aluno";

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  mustChangePassword: boolean;
};

/** Usuário da sessão atual, ou null (sem sessão ou usuário arquivado). */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  return userFromHeaders(await headers());
});

/** Versão sem next/headers (testável). */
export async function userFromHeaders(h: Headers): Promise<CurrentUser | null> {
  const s = await auth.api.getSession({ headers: h });
  if (!s) return null;
  const u = s.user as typeof s.user & { role: Role; mustChangePassword?: boolean; archivedAt?: Date | null };
  if (u.archivedAt) return null;
  return { id: u.id, name: u.name, email: u.email, role: u.role, mustChangePassword: !!u.mustChangePassword };
}

/** Exige sessão; manda para /trocar-senha se a troca for obrigatória (exceto `allowPasswordChange`). */
export async function requireUser(opts: { allowPasswordChange?: boolean } = {}): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword && !opts.allowPasswordChange) redirect("/trocar-senha");
  return user;
}
