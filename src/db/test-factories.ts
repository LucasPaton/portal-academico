import { db } from "@/db";
import { assessments, classes, courses, enrollments, lessons, subjects, users } from "@/db/schema";

const uid = () => crypto.randomUUID();
const one = <T>(rows: T[]): T => rows[0];

export async function makeUser(role: (typeof users.$inferInsert)["role"], overrides: Partial<typeof users.$inferInsert> = {}) {
  const id = uid();
  return one(await db.insert(users).values({ id, name: `U ${id.slice(0, 6)}`, email: `${id}@teste.dev`, role, ...overrides }).returning());
}

export async function makeCourse() {
  return one(await db.insert(courses).values({ name: `Curso ${uid()}` }).returning());
}

export async function makeSubject(courseId: string) {
  return one(await db.insert(subjects).values({ courseId, name: `Disc ${uid()}`, workloadHours: 60 }).returning());
}

export async function makeClass(v: { subjectId: string; professorId: string }) {
  return one(await db.insert(classes).values({ ...v, term: "2026.1", name: `T ${uid()}` }).returning());
}

export async function enroll(classId: string, studentId: string) {
  return one(await db.insert(enrollments).values({ classId, studentId }).returning());
}

export async function makeLesson(classId: string, date = "2026-03-02") {
  return one(await db.insert(lessons).values({ classId, date, topic: "Tema" }).returning());
}

export async function makeAssessment(
  classId: string,
  o: { kind?: "regular" | "recuperacao"; weight?: string } = {},
) {
  return one(await db.insert(assessments).values({ classId, name: `Av ${uid()}`, ...o }).returning());
}
