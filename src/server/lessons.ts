import { and, count, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { attendance, enrollments, lessons, users } from "@/db/schema";
import { attendanceStatusEnum } from "@/db/schema/grading";
import { assertClassAccess, canManageClass, ForbiddenError } from "@/server/authz";
import { DomainError } from "@/server/errors";
import type { CurrentUser } from "@/server/session";

export type AttendanceStatus = (typeof attendanceStatusEnum.enumValues)[number];

export function validDate(s: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

async function assertManage(actor: CurrentUser, classId: string) {
  if (!(await canManageClass(actor, classId))) throw new ForbiddenError();
}

/** Resolve a turma da aula e exige gestão; aula inexistente → Forbidden (sem vazar existência). */
async function manageLesson(actor: CurrentUser, lessonId: string) {
  const [l] = await db.select({ classId: lessons.classId }).from(lessons).where(eq(lessons.id, lessonId));
  if (!l) throw new ForbiddenError();
  await assertManage(actor, l.classId);
  return l.classId;
}

export async function createLesson(actor: CurrentUser, classId: string, input: { date: string; topic: string }) {
  await assertManage(actor, classId);
  if (typeof input.date !== "string" || !validDate(input.date)) throw new DomainError("Data inválida");
  const topic = typeof input.topic === "string" ? input.topic.trim() : "";
  if (topic.length < 1 || topic.length > 200) throw new DomainError("Conteúdo deve ter entre 1 e 200 caracteres");
  return (await db.insert(lessons).values({ classId, date: input.date, topic }).returning())[0];
}

export async function deleteLesson(actor: CurrentUser, lessonId: string) {
  await manageLesson(actor, lessonId);
  await db.delete(lessons).where(eq(lessons.id, lessonId)); // attendance cai em cascata
}

export async function listLessons(actor: CurrentUser, classId: string) {
  await assertClassAccess(actor, classId);
  return db
    .select({ id: lessons.id, date: lessons.date, topic: lessons.topic, recorded: count(attendance.id) })
    .from(lessons)
    .leftJoin(attendance, eq(attendance.lessonId, lessons.id))
    .where(eq(lessons.classId, classId))
    .groupBy(lessons.id)
    .orderBy(desc(lessons.date), desc(lessons.createdAt));
}

export async function getRollCall(actor: CurrentUser, lessonId: string) {
  const classId = await manageLesson(actor, lessonId);
  return db
    .select({ studentId: users.id, name: users.name, status: attendance.status })
    .from(enrollments)
    .innerJoin(users, eq(users.id, enrollments.studentId))
    .leftJoin(attendance, and(eq(attendance.lessonId, lessonId), eq(attendance.studentId, enrollments.studentId)))
    .where(eq(enrollments.classId, classId))
    .orderBy(users.name);
}

export async function recordAttendance(
  actor: CurrentUser,
  lessonId: string,
  entries: { studentId: string; status: AttendanceStatus }[],
) {
  const classId = await manageLesson(actor, lessonId);
  if (entries.some((e) => !attendanceStatusEnum.enumValues.includes(e.status))) throw new DomainError("Status inválido");
  const ids = entries.map((e) => e.studentId);
  if (new Set(ids).size !== ids.length) throw new DomainError("Aluno repetido na chamada");
  if (!ids.length) return;
  const enrolled = await db
    .select({ id: enrollments.studentId })
    .from(enrollments)
    .where(and(eq(enrollments.classId, classId), inArray(enrollments.studentId, ids)));
  if (enrolled.length !== ids.length) throw new DomainError("Aluno não matriculado nesta turma");
  await db.transaction(async (tx) => {
    await tx
      .insert(attendance)
      .values(entries.map((e) => ({ lessonId, studentId: e.studentId, status: e.status })))
      .onConflictDoUpdate({ target: [attendance.lessonId, attendance.studentId], set: { status: sql`excluded.status` } });
  });
}

export async function attendanceSummary(actor: CurrentUser, classId: string, studentId: string) {
  if (actor.role === "aluno") {
    if (actor.id !== studentId) throw new ForbiddenError();
    await assertClassAccess(actor, classId);
  } else {
    await assertManage(actor, classId);
    const [enr] = await db
      .select({ id: enrollments.id })
      .from(enrollments)
      .where(and(eq(enrollments.classId, classId), eq(enrollments.studentId, studentId)));
    if (!enr) throw new DomainError("Aluno não matriculado nesta turma");
  }
  const rows = await db
    .select({ status: attendance.status, n: count() })
    .from(attendance)
    .innerJoin(lessons, eq(lessons.id, attendance.lessonId))
    .where(and(eq(lessons.classId, classId), eq(attendance.studentId, studentId)))
    .groupBy(attendance.status);
  const n = (s: AttendanceStatus) => rows.find((r) => r.status === s)?.n ?? 0;
  return { given: rows.reduce((a, r) => a + r.n, 0), absences: n("falta"), justified: n("justificada") };
}
