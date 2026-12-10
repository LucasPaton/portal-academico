import { randomInt } from "node:crypto";
import { and, asc, eq, ilike, or, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { accounts, classes, enrollments, users } from "@/db/schema";
import { auth } from "@/lib/auth";
import { requireRole } from "@/server/authz";
import { DomainError, isUniqueViolation } from "@/server/errors";
import type { CurrentUser, Role } from "@/server/session";

// Sem 0/O/1/l/I para não confundir ao ditar/digitar.
const ALPHABET = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const tempPassword = () => Array.from({ length: 12 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

export async function createUser(actor: CurrentUser, input: { name: string; email: string; role: Role }) {
  requireRole(actor, "admin");
  const id = crypto.randomUUID();
  const temporaryPassword = tempPassword();
  const hash = await (await auth.$context).password.hash(temporaryPassword);
  try {
    const user = await db.transaction(async (tx) => {
      const [u] = await tx
        .insert(users)
        .values({ id, name: input.name.trim(), email: input.email.trim().toLowerCase(), role: input.role, mustChangePassword: true })
        .returning();
      await tx.insert(accounts).values({ id: crypto.randomUUID(), accountId: id, providerId: "credential", userId: id, password: hash });
      return u;
    });
    return { user, temporaryPassword };
  } catch (e) {
    if (isUniqueViolation(e)) throw new DomainError("E-mail já cadastrado");
    throw e;
  }
}

export async function updateUser(actor: CurrentUser, id: string, input: { name?: string; role?: Role }) {
  requireRole(actor, "admin");
  if (input.role && id === actor.id && input.role !== actor.role) throw new DomainError("Você não pode alterar o próprio papel");
  const [cur] = await db.select({ role: users.role }).from(users).where(eq(users.id, id));
  if (!cur) throw new DomainError("Usuário não encontrado");
  if (input.role && input.role !== cur.role) {
    const [owns] = await db.select({ id: classes.id }).from(classes).where(eq(classes.professorId, id)).limit(1);
    if (owns) throw new DomainError("Usuário é professor de turmas; reatribua antes de mudar o papel");
    const [enr] = await db.select({ id: enrollments.id }).from(enrollments).where(eq(enrollments.studentId, id)).limit(1);
    if (enr) throw new DomainError("Usuário está matriculado em turmas; remova as matrículas antes de mudar o papel");
  }
  const set = { ...(input.name !== undefined && { name: input.name.trim() }), ...(input.role && { role: input.role }), updatedAt: new Date() };
  const [u] = await db.update(users).set(set).where(eq(users.id, id)).returning();
  if (!u) throw new DomainError("Usuário não encontrado");
  return u;
}

// ponytail: sem paginação; adicionar quando as listas crescerem.
export async function listUsers(actor: CurrentUser, filter: { role?: Role; q?: string } = {}) {
  requireRole(actor, "admin");
  const conds: SQL[] = [];
  if (filter.role) conds.push(eq(users.role, filter.role));
  if (filter.q?.trim()) {
    const like = `%${filter.q.trim().replace(/[\\%_]/g, "\\$&")}%`;
    conds.push(or(ilike(users.name, like), ilike(users.email, like))!);
  }
  return db.select().from(users).where(and(...conds)).orderBy(asc(users.name));
}
