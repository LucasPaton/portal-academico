import { and, asc, desc, eq, ilike, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { assessments, attendance, classes, courses, enrollments, grades, lessons, subjects, users } from "@/db/schema";
import { assertClassAccess, requireRole } from "@/server/authz";
import { DomainError, isUniqueViolation } from "@/server/errors";
import type { CurrentUser } from "@/server/session";

const text = z.string().trim().min(1, "Campo obrigatório").max(200);
const grade = z.number().min(0, "A nota deve estar entre 0 e 10").max(10, "A nota deve estar entre 0 e 10");
const courseRules = {
  minAverage: grade,
  minRecoveryGrade: grade,
  minAttendancePct: z.number().int("A frequência deve ser um número inteiro").min(0, "A frequência deve estar entre 0 e 100").max(100, "A frequência deve estar entre 0 e 100"),
};
const courseSchema = z.object({ name: text, ...courseRules });

function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const r = schema.safeParse(data);
  if (!r.success) throw new DomainError(r.error.issues[0].message);
  return r.data;
}

/** Executa a escrita e traduz violação de unicidade (23505) na mensagem dada. */
async function writing<T>(fn: () => Promise<T>, duplicate: string): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (isUniqueViolation(e)) throw new DomainError(duplicate);
    throw e;
  }
}

type CourseInput = { name: string; minAverage?: number; minRecoveryGrade?: number; minAttendancePct?: number };
const courseValues = (d: Partial<z.infer<typeof courseSchema>>) => ({
  ...(d.name !== undefined && { name: d.name }),
  ...(d.minAverage !== undefined && { minAverage: d.minAverage.toFixed(2) }),
  ...(d.minRecoveryGrade !== undefined && { minRecoveryGrade: d.minRecoveryGrade.toFixed(2) }),
  ...(d.minAttendancePct !== undefined && { minAttendancePct: d.minAttendancePct }),
});

export async function createCourse(actor: CurrentUser, input: CourseInput) {
  requireRole(actor, "admin");
  const d = parse(courseSchema.partial().required({ name: true }), input);
  return writing(async () => (await db.insert(courses).values({ name: d.name, ...courseValues(d) }).returning())[0], "Já existe um curso com esse nome");
}

export async function updateCourse(actor: CurrentUser, id: string, input: Partial<CourseInput>) {
  requireRole(actor, "admin");
  const d = parse(courseSchema.partial(), input);
  const values = courseValues(d);
  if (!Object.keys(values).length) throw new DomainError("Nada para atualizar");
  const [c] = await writing(() => db.update(courses).set(values).where(eq(courses.id, id)).returning(), "Já existe um curso com esse nome");
  if (!c) throw new DomainError("Curso não encontrado");
  return c;
}

export async function listCourses(actor: CurrentUser, q?: string) {
  requireRole(actor, "admin");
  return db.select().from(courses).where(q?.trim() ? ilike(courses.name, `%${q.trim().replace(/[\\%_]/g, "\\$&")}%`) : undefined).orderBy(asc(courses.name));
}

const subjectSchema = z.object({ courseId: z.string().min(1, "Selecione o curso"), name: text, workloadHours: z.number().int("Carga horária inválida").min(1, "Carga horária inválida").max(2000, "Carga horária inválida") });

export async function createSubject(actor: CurrentUser, input: z.input<typeof subjectSchema>) {
  requireRole(actor, "admin");
  const d = parse(subjectSchema, input);
  return writing(async () => (await db.insert(subjects).values(d).returning())[0], "Já existe uma disciplina com esse nome neste curso");
}

export async function listSubjects(actor: CurrentUser, q?: string) {
  requireRole(actor, "admin");
  return db
    .select({ id: subjects.id, name: subjects.name, workloadHours: subjects.workloadHours, courseId: subjects.courseId, courseName: courses.name })
    .from(subjects)
    .innerJoin(courses, eq(courses.id, subjects.courseId))
    .where(q?.trim() ? ilike(subjects.name, `%${q.trim().replace(/[\\%_]/g, "\\$&")}%`) : undefined)
    .orderBy(asc(courses.name), asc(subjects.name));
}

const classSchema = z.object({ subjectId: z.string().min(1, "Selecione a disciplina"), professorId: z.string().min(1, "Selecione o professor"), term: text, name: text });

async function assertRole(userId: string, role: "professor" | "aluno", message: string) {
  const [u] = await db.select({ role: users.role, archivedAt: users.archivedAt }).from(users).where(eq(users.id, userId));
  if (!u || u.role !== role || u.archivedAt) throw new DomainError(message);
}

export async function createClass(actor: CurrentUser, input: z.input<typeof classSchema>) {
  requireRole(actor, "admin");
  const d = parse(classSchema, input);
  await assertRole(d.professorId, "professor", "O responsável deve ser um professor");
  return writing(async () => (await db.insert(classes).values(d).returning())[0], "Já existe uma turma com esse nome nesta disciplina e período");
}

export async function enrollStudent(actor: CurrentUser, classId: string, studentId: string) {
  requireRole(actor, "admin");
  await assertRole(studentId, "aluno", "Só é possível matricular alunos");
  const [cls] = await db.select({ id: classes.id }).from(classes).where(eq(classes.id, classId));
  if (!cls) throw new DomainError("Turma não encontrada");
  return writing(async () => (await db.insert(enrollments).values({ classId, studentId }).returning())[0], "Aluno já matriculado nesta turma");
}

export async function unenrollStudent(actor: CurrentUser, classId: string, studentId: string) {
  requireRole(actor, "admin");
  const [att] = await db
    .select({ id: attendance.id })
    .from(attendance)
    .innerJoin(lessons, eq(lessons.id, attendance.lessonId))
    .where(and(eq(lessons.classId, classId), eq(attendance.studentId, studentId)))
    .limit(1);
  const [gr] = await db
    .select({ id: grades.id })
    .from(grades)
    .innerJoin(assessments, eq(assessments.id, grades.assessmentId))
    .where(and(eq(assessments.classId, classId), eq(grades.studentId, studentId)))
    .limit(1);
  if (att || gr) throw new DomainError("Aluno tem notas ou frequência registradas nesta turma");
  await db.delete(enrollments).where(and(eq(enrollments.classId, classId), eq(enrollments.studentId, studentId)));
}

/** Turmas visíveis ao usuário: admin todas, professor as suas, aluno as matriculadas. */
export async function listMyClasses(actor: CurrentUser) {
  const q = db
    .select({
      id: classes.id, name: classes.name, term: classes.term,
      subjectName: subjects.name, courseName: courses.name, professorName: users.name,
    })
    .from(classes)
    .innerJoin(subjects, eq(subjects.id, classes.subjectId))
    .innerJoin(courses, eq(courses.id, subjects.courseId))
    .innerJoin(users, eq(users.id, classes.professorId));
  const ordered = [desc(classes.term), asc(subjects.name), asc(classes.name)] as const;
  if (actor.role === "admin") return q.orderBy(...ordered);
  if (actor.role === "professor") return q.where(eq(classes.professorId, actor.id)).orderBy(...ordered);
  return q
    .where(inArray(classes.id, db.select({ id: enrollments.classId }).from(enrollments).where(eq(enrollments.studentId, actor.id))))
    .orderBy(...ordered);
}

export async function getClassDetail(actor: CurrentUser, classId: string) {
  await assertClassAccess(actor, classId);
  const [row] = await db
    .select({ cls: classes, subject: subjects, course: courses, professorName: users.name })
    .from(classes)
    .innerJoin(subjects, eq(subjects.id, classes.subjectId))
    .innerJoin(courses, eq(courses.id, subjects.courseId))
    .innerJoin(users, eq(users.id, classes.professorId))
    .where(eq(classes.id, classId));
  const roster = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(enrollments)
    .innerJoin(users, eq(users.id, enrollments.studentId))
    .where(eq(enrollments.classId, classId))
    .orderBy(asc(users.name));
  // Privacidade (LGPD): aluno vê só os nomes dos colegas, sem e-mail.
  const students = actor.role === "aluno" ? roster.map(({ id, name }) => ({ id, name })) : roster;
  return { class: row.cls, subject: row.subject, course: row.course, professorName: row.professorName, students: students as { id: string; name: string; email?: string }[] };
}

/** Opções para os formulários (admin). */
export async function listPeople(actor: CurrentUser, role: "professor" | "aluno") {
  requireRole(actor, "admin");
  return db.select({ id: users.id, name: users.name }).from(users).where(and(eq(users.role, role), isNull(users.archivedAt))).orderBy(asc(users.name));
}
