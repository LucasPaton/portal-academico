import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { assessments, attendance, classes, courses, enrollments, grades, lessons, subjects, users } from "@/db/schema";
import { assertClassAccess, canManageClass, ForbiddenError, requireRole } from "@/server/authz";
import { DomainError, isUniqueViolation } from "@/server/errors";
import { validDate } from "@/server/lessons";
import type { CurrentUser } from "@/server/session";
import { computeStanding, type Rules, type Standing } from "@/server/standing";

type Kind = "regular" | "recuperacao";
type Att = { given: number; absences: number };

/** numeric do banco chega como string; converte uma vez. */
const toNum = (v: string) => Number(v);

async function assertManage(actor: CurrentUser, classId: string) {
  if (!(await canManageClass(actor, classId))) throw new ForbiddenError();
}

/** Resolve a turma da avaliação e exige gestão; inexistente → Forbidden. */
async function manageAssessment(actor: CurrentUser, assessmentId: string) {
  const [a] = await db.select({ classId: assessments.classId }).from(assessments).where(eq(assessments.id, assessmentId));
  if (!a) throw new ForbiddenError();
  await assertManage(actor, a.classId);
  return a.classId;
}

/** Chave de mapas por matrícula. */
const key = (classId: string, studentId: string) => `${classId}:${studentId}`;

async function classInfos(classIds: string[]) {
  const rows = await db
    .select({
      classId: classes.id,
      subjectName: subjects.name,
      className: classes.name,
      term: classes.term,
      professorName: users.name,
      courseId: courses.id,
      courseName: courses.name,
      minAverage: courses.minAverage,
      minRecoveryGrade: courses.minRecoveryGrade,
      minAttendancePct: courses.minAttendancePct,
    })
    .from(classes)
    .innerJoin(subjects, eq(subjects.id, classes.subjectId))
    .innerJoin(courses, eq(courses.id, subjects.courseId))
    .innerJoin(users, eq(users.id, classes.professorId))
    .where(inArray(classes.id, classIds));
  return new Map(
    rows.map((c) => {
      const rules: Rules = {
        minAverage: toNum(c.minAverage),
        minRecoveryGrade: toNum(c.minRecoveryGrade),
        minAttendancePct: c.minAttendancePct,
      };
      return [c.classId, { ...c, rules }];
    }),
  );
}

async function classInfo(classId: string) {
  const c = (await classInfos([classId])).get(classId);
  if (!c) throw new ForbiddenError();
  return c;
}

/** Avaliações por turma: regulares antes da recuperação; depois data (sem data por último) e nome. */
async function assessmentsByClass(classIds: string[]) {
  const rows = await db
    .select({ id: assessments.id, classId: assessments.classId, name: assessments.name, kind: assessments.kind, weight: assessments.weight, date: assessments.date })
    .from(assessments)
    .where(inArray(assessments.classId, classIds));
  const sorted = rows
    .map((r) => ({ id: r.id, classId: r.classId, name: r.name, kind: r.kind, weight: toNum(r.weight), date: r.date }))
    .sort(
      (a, b) =>
        Number(a.kind === "recuperacao") - Number(b.kind === "recuperacao") ||
        (a.date ?? "9999").localeCompare(b.date ?? "9999") ||
        a.name.localeCompare(b.name),
    );
  const m = new Map<string, typeof sorted>();
  for (const a of sorted) m.set(a.classId, [...(m.get(a.classId) ?? []), a]);
  return m;
}

const classAssessments = async (classId: string) => (await assessmentsByClass([classId])).get(classId) ?? [];

type Assessment = Awaited<ReturnType<typeof classAssessments>>[number];

function standingOf(rules: Rules, list: Assessment[], values: Map<string, number>, att: Att): Standing {
  const val = (a: Assessment) => values.get(a.id) ?? null;
  const rec = list.find((a) => a.kind === "recuperacao");
  return computeStanding({
    rules,
    assessments: list.filter((a) => a.kind === "regular").map((a) => ({ weight: a.weight, value: val(a) })),
    recovery: rec ? val(rec) : null,
    attendance: att,
  });
}

/** Faltas (falta + justificada não conta) e aulas dadas por matrícula (`key`), numa consulta só. */
async function attendanceByStudent(classIds: string[], studentIds?: string[]) {
  const rows = await db
    .select({ classId: lessons.classId, studentId: attendance.studentId, status: attendance.status, n: sql<number>`count(*)::int` })
    .from(attendance)
    .innerJoin(lessons, eq(lessons.id, attendance.lessonId))
    .where(and(inArray(lessons.classId, classIds), studentIds && inArray(attendance.studentId, studentIds)))
    .groupBy(lessons.classId, attendance.studentId, attendance.status);
  const m = new Map<string, Att>();
  for (const r of rows) {
    const k = key(r.classId, r.studentId);
    const a = m.get(k) ?? { given: 0, absences: 0 };
    a.given += r.n;
    if (r.status === "falta") a.absences += r.n;
    m.set(k, a);
  }
  return m;
}

/** Notas por matrícula (`key`) → avaliação → valor, numa consulta só. */
async function gradesByStudent(classIds: string[], studentIds?: string[]) {
  const rows = await db
    .select({ classId: assessments.classId, studentId: grades.studentId, assessmentId: grades.assessmentId, value: grades.value })
    .from(grades)
    .innerJoin(assessments, eq(assessments.id, grades.assessmentId))
    .where(and(inArray(assessments.classId, classIds), studentIds && inArray(grades.studentId, studentIds)));
  const m = new Map<string, Map<string, number>>();
  for (const r of rows) {
    const k = key(r.classId, r.studentId);
    const g = m.get(k) ?? new Map<string, number>();
    g.set(r.assessmentId, toNum(r.value));
    m.set(k, g);
  }
  return m;
}

const NO_ATT: Att = { given: 0, absences: 0 };

export async function createAssessment(
  actor: CurrentUser,
  classId: string,
  input: { name: string; weight: number; kind: Kind; date?: string },
) {
  await assertManage(actor, classId);
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (name.length < 1 || name.length > 100) throw new DomainError("Nome deve ter entre 1 e 100 caracteres");
  const w = input.weight;
  if (typeof w !== "number" || !Number.isFinite(w) || w <= 0 || w > 10 || Math.abs(w * 100 - Math.round(w * 100)) > 1e-9)
    throw new DomainError("Peso deve estar entre 0,01 e 10");
  if (input.kind !== "regular" && input.kind !== "recuperacao") throw new DomainError("Tipo inválido");
  let date: string | null = null;
  if (input.date !== undefined && input.date !== "") {
    if (typeof input.date !== "string" || !validDate(input.date)) throw new DomainError("Data inválida");
    date = input.date;
  }
  try {
    return (await db.insert(assessments).values({ classId, name, kind: input.kind, weight: w.toFixed(2), date }).returning())[0];
  } catch (e) {
    if (isUniqueViolation(e)) throw new DomainError("Esta turma já tem prova de recuperação");
    throw e;
  }
}

export async function deleteAssessment(actor: CurrentUser, assessmentId: string) {
  await manageAssessment(actor, assessmentId);
  await db.delete(assessments).where(eq(assessments.id, assessmentId)); // notas caem em cascata
}

export async function recordGrades(
  actor: CurrentUser,
  assessmentId: string,
  entries: { studentId: string; value: number | null }[],
) {
  const classId = await manageAssessment(actor, assessmentId);
  for (const e of entries) {
    const v = e.value;
    if (v === null) continue;
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 10) throw new DomainError("Nota deve estar entre 0 e 10");
    if (Math.abs(v * 100 - Math.round(v * 100)) > 1e-9) throw new DomainError("Nota deve ter no máximo 2 casas decimais");
  }
  const ids = entries.map((e) => e.studentId);
  if (new Set(ids).size !== ids.length) throw new DomainError("Aluno repetido nas notas");
  if (!ids.length) return;
  const enrolled = await db
    .select({ id: enrollments.studentId })
    .from(enrollments)
    .where(and(eq(enrollments.classId, classId), inArray(enrollments.studentId, ids)));
  if (enrolled.length !== ids.length) throw new DomainError("Aluno não matriculado nesta turma");
  const toDelete = entries.filter((e) => e.value === null).map((e) => e.studentId);
  const toSet = entries.filter((e): e is { studentId: string; value: number } => e.value !== null);
  await db.transaction(async (tx) => {
    if (toDelete.length)
      await tx.delete(grades).where(and(eq(grades.assessmentId, assessmentId), inArray(grades.studentId, toDelete)));
    if (toSet.length)
      await tx
        .insert(grades)
        .values(toSet.map((e) => ({ assessmentId, studentId: e.studentId, value: e.value.toFixed(2) })))
        .onConflictDoUpdate({ target: [grades.assessmentId, grades.studentId], set: { value: sql`excluded.value` } });
  });
}

export async function gradebook(actor: CurrentUser, classId: string) {
  await assertManage(actor, classId);
  const info = await classInfo(classId);
  const list = await classAssessments(classId);
  const students = await db
    .select({ id: users.id, name: users.name })
    .from(enrollments)
    .innerJoin(users, eq(users.id, enrollments.studentId))
    .where(eq(enrollments.classId, classId))
    .orderBy(users.name);
  const [gm, am] = await Promise.all([gradesByStudent([classId]), attendanceByStudent([classId])]);
  const rows = students.map((student) => {
    const values = gm.get(key(classId, student.id)) ?? new Map<string, number>();
    return {
      student,
      grades: Object.fromEntries(list.map((a) => [a.id, values.get(a.id) ?? null])) as Record<string, number | null>,
      standing: standingOf(info.rules, list, values, am.get(key(classId, student.id)) ?? NO_ATT),
    };
  });
  return { assessments: list.map(({ id, name, kind, weight }) => ({ id, name, kind, weight })), rows };
}

export async function studentStanding(actor: CurrentUser, classId: string, studentId: string) {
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
  return standingFor(classId, studentId);
}

async function standingFor(classId: string, studentId: string) {
  const info = await classInfo(classId);
  const list = await classAssessments(classId);
  const values = (await gradesByStudent([classId], [studentId])).get(key(classId, studentId)) ?? new Map<string, number>();
  const att = (await attendanceByStudent([classId], [studentId])).get(key(classId, studentId)) ?? NO_ATT;
  return {
    standing: standingOf(info.rules, list, values, att),
    grades: list.map((a) => ({
      assessmentId: a.id,
      name: a.name,
      kind: a.kind,
      weight: a.weight,
      value: values.get(a.id) ?? null,
    })),
  };
}

/**
 * Situação de cada matrícula das turmas dadas (ou só do aluno `studentId`), em 5 consultas
 * qualquer que seja o número de turmas. Não autoriza: quem chama escolhe as turmas.
 */
export async function classStandings(classIds: string[], studentId?: string) {
  if (!classIds.length) return [];
  const only = studentId ? [studentId] : undefined;
  const [infos, lists, students, gm, am] = await Promise.all([
    classInfos(classIds),
    assessmentsByClass(classIds),
    db
      .select({ classId: enrollments.classId, id: users.id, name: users.name })
      .from(enrollments)
      .innerJoin(users, eq(users.id, enrollments.studentId))
      .where(and(inArray(enrollments.classId, classIds), only && inArray(enrollments.studentId, only)))
      .orderBy(users.name),
    gradesByStudent(classIds, only),
    attendanceByStudent(classIds, only),
  ]);
  return students.flatMap(({ classId, ...student }) => {
    const info = infos.get(classId);
    if (!info) return [];
    const k = key(classId, student.id);
    const { subjectName, className, term, professorName, courseId, courseName, rules } = info;
    const standing = standingOf(rules, lists.get(classId) ?? [], gm.get(k) ?? new Map<string, number>(), am.get(k) ?? NO_ATT);
    return [{ classId, subjectName, className, term, professorName, courseId, courseName, student, standing }];
  });
}

export async function reportCard(actor: CurrentUser) {
  requireRole(actor, "aluno");
  const mine = await db
    .select({ classId: enrollments.classId })
    .from(enrollments)
    .where(eq(enrollments.studentId, actor.id));
  const rows = await classStandings(mine.map((m) => m.classId), actor.id);
  return rows
    .map(({ classId, subjectName, className, term, professorName, standing }) => ({
      classId, subjectName, className, term, professorName, standing,
    }))
    .sort((a, b) => a.subjectName.localeCompare(b.subjectName) || a.className.localeCompare(b.className));
}
