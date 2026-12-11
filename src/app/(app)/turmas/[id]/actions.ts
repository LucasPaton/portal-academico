"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { formData, guard, type ActionResult, num, parseGrades, parseRollCall } from "@/server/action";
import { createAssessment, deleteAssessment, recordGrades } from "@/server/grades";
import { createLesson, deleteLesson, recordAttendance } from "@/server/lessons";

const isId = (v: string) => z.uuid().safeParse(v).success;
const bad = (error: string): ActionResult => ({ ok: false, error });
const badClass = (c: string) => !isId(c) && bad("Turma inválida");
const lesson = z.object({ date: z.string().min(1, "Informe a data"), topic: z.string() });
const assessment = z.object({ name: z.string(), weight: num("Peso inválido"), kind: z.enum(["regular", "recuperacao"], "Tipo inválido") });

const classPath = (classId: string, sub: string) => `/turmas/${classId}/${sub}`;

export async function createLessonAction(classId: string, fd: FormData) {
  const e = badClass(classId) || null;
  if (e) return e;
  return guard(classPath(classId, "aulas"), async (actor) => {
    await createLesson(actor, classId, formData(lesson, fd));
  });
}

export async function deleteLessonAction(classId: string, lessonId: string) {
  const e = badClass(classId) || !isId(lessonId) && bad("Aula inválida") || null;
  if (e) return e;
  return guard(classPath(classId, "aulas"), async (actor) => {
    await deleteLesson(actor, lessonId);
  });
}

export async function saveRollCallAction(classId: string, lessonId: string, fd: FormData) {
  const e = badClass(classId) || !isId(lessonId) && bad("Aula inválida") || null;
  if (e) return e;
  return guard(classPath(classId, `aulas/${lessonId}`), async (actor) => {
    await recordAttendance(actor, lessonId, parseRollCall(fd));
    revalidatePath(classPath(classId, "aulas")); // contagem "chamada feita N/M"
  });
}

export async function createAssessmentAction(classId: string, fd: FormData) {
  const e = badClass(classId) || null;
  if (e) return e;
  return guard(classPath(classId, "notas"), async (actor) => {
    const weight = String(fd.get("weight") ?? "").replace(",", ".");
    await createAssessment(actor, classId, formData(assessment, fd, { weight }));
  });
}

export async function deleteAssessmentAction(classId: string, assessmentId: string) {
  const e = badClass(classId) || !isId(assessmentId) && bad("Avaliação inválida") || null;
  if (e) return e;
  return guard(classPath(classId, "notas"), async (actor) => {
    await deleteAssessment(actor, assessmentId);
  });
}

export async function saveGradesAction(classId: string, assessmentId: string, fd: FormData) {
  const e = badClass(classId) || !isId(assessmentId) && bad("Avaliação inválida") || null;
  if (e) return e;
  return guard(classPath(classId, "notas"), async (actor) => {
    await recordGrades(actor, assessmentId, parseGrades(fd));
  });
}
