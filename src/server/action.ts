import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z, type ZodType } from "zod";
import { ForbiddenError, requireRole } from "@/server/authz";
import { DomainError } from "@/server/errors";
import { requireUser, type CurrentUser } from "@/server/session";

export type ActionResult = { ok: true; temporaryPassword?: string } | { ok: false; error: string };

/** Páginas de admin: exige sessão e papel admin (outros papéis veem 404). */
export async function requireAdminPage(): Promise<CurrentUser> {
  const user = await requireUser();
  try {
    requireRole(user, "admin");
  } catch (e) {
    if (e instanceof ForbiddenError) notFound();
    throw e;
  }
  return user;
}

/** Envolve uma Server Action: exige sessão (fora do try: redirect lança), traduz erros conhecidos e revalida a rota. */
export async function guard(path: string, fn: (actor: CurrentUser) => Promise<void | { temporaryPassword: string }>): Promise<ActionResult> {
  const actor = await requireUser();
  try {
    const r = await fn(actor);
    revalidatePath(path);
    return r ? { ok: true, temporaryPassword: r.temporaryPassword } : { ok: true };
  } catch (e) {
    if (e instanceof ForbiddenError) return { ok: false, error: "Acesso negado" };
    if (e instanceof DomainError) return { ok: false, error: e.message };
    console.error(e); // nunca inclui dados do formulário (senhas)
    return { ok: false, error: "Algo deu errado. Tente novamente." };
  }
}

/** Número de campo de formulário: vazio é erro (não vira 0). */
export const num = (msg: string) => z.preprocess((v) => (v === "" ? undefined : v), z.coerce.number(msg));

/** Nota de campo de formulário: "7,5" ou "7.5"; vazio → null; fora de 0–10 é erro. */
export const grade = (msg = "Nota inválida") =>
  z.preprocess(
    (v) => {
      const s = typeof v === "string" ? v.trim().replace(",", ".") : v;
      if (s === "" || s == null) return null;
      return typeof s === "string" && /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : undefined;
    },
    z.number(msg).min(0, "Nota deve estar entre 0 e 10").max(10, "Nota deve estar entre 0 e 10").nullable(),
  );

/** Valida FormData com zod; devolve a primeira mensagem de erro como DomainError. */
export function formData<T>(schema: ZodType<T>, fd: FormData, extra: object = {}): T {
  const r = schema.safeParse({ ...Object.fromEntries(fd), ...extra });
  if (!r.success) throw new DomainError(r.error.issues[0].message);
  return r.data;
}

/** Campos `prefix[<id>]` do FormData → pares [id, valor]. */
export function bracketed(fd: FormData, prefix: string): [string, string][] {
  const out: [string, string][] = [];
  for (const [k, v] of fd) {
    if (typeof v === "string" && k.startsWith(`${prefix}[`) && k.endsWith("]") && k.length > prefix.length + 2)
      out.push([k.slice(prefix.length + 1, -1), v]);
  }
  return out;
}

const attendanceStatus = z.enum(["presente", "falta", "justificada"], "Status inválido");
const studentId = z.uuid("Aluno inválido");

export function parseRollCall(fd: FormData) {
  const entries = bracketed(fd, "status").map(([id, s]) => ({
    studentId: formData(z.object({ id: studentId, s: attendanceStatus }), new FormData(), { id, s }).id,
    status: attendanceStatus.parse(s),
  }));
  if (!entries.length) throw new DomainError("Nenhum aluno para salvar");
  return entries;
}

export function parseGrades(fd: FormData) {
  const entries = bracketed(fd, "grade").map(([id, raw]) => {
    const g = grade().safeParse(raw);
    if (!g.success) throw new DomainError(g.error.issues[0].message);
    const sid = studentId.safeParse(id);
    if (!sid.success) throw new DomainError(sid.error.issues[0].message);
    return { studentId: sid.data, value: g.data };
  });
  if (!entries.length) throw new DomainError("Nenhum aluno para salvar");
  return entries;
}
