import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { classes, enrollments } from "@/db/schema";
import type { CurrentUser } from "@/server/session";

export type Role = CurrentUser["role"];

export class ForbiddenError extends Error {
  constructor(message = "Acesso negado") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export function requireRole(user: CurrentUser, ...roles: Role[]): void {
  if (!roles.includes(user.role)) throw new ForbiddenError();
}

/** Uma consulta: a turma (com a matrícula do usuário, se houver). Turma inexistente → false. */
export async function canAccessClass(user: CurrentUser, classId: string): Promise<boolean> {
  const [row] = await db
    .select({ professorId: classes.professorId, enrollmentId: enrollments.id })
    .from(classes)
    .leftJoin(enrollments, and(eq(enrollments.classId, classes.id), eq(enrollments.studentId, user.id)))
    .where(eq(classes.id, classId));
  if (!row) return false;
  if (user.role === "admin") return true;
  if (user.role === "professor") return row.professorId === user.id;
  return row.enrollmentId !== null;
}

export async function assertClassAccess(user: CurrentUser, classId: string): Promise<void> {
  if (!(await canAccessClass(user, classId))) throw new ForbiddenError();
}

export async function canManageClass(user: CurrentUser, classId: string): Promise<boolean> {
  if (user.role === "aluno") return false;
  return canAccessClass(user, classId);
}
