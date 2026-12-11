"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { formData, guard, num, parseGrades, parseRollCall } from "@/server/action";
import { createAssessment, deleteAssessment, recordGrades } from "@/server/grades";
import { createLesson, deleteLesson, recordAttendance } from "@/server/lessons";

const uuid = (m: string) => z.uuid(m);
const lesson = z.object({ date: z.string().min(1, "Informe a data"), topic: z.string() });
const assessment = z.object({ name: z.string(), weight: num("Peso inválido"), kind: z.enum(["regular", "recuperacao"], "Tipo inválido") });

const classIdSchema = z.uuid("Turma inválida");
const classPath = (classId: string, sub: string) => `/turmas/${classIdSchema.parse(classId)}/${sub}`;

export async function createLessonAction(classId: string, fd: FormData) {
  return guard(classPath(classId, "aulas"), async (actor) => {
    uuid("Turma inválida").parse(classId);
    await createLesson(actor, classId, formData(lesson, fd));
  });
}

export async function deleteLessonAction(classId: string, lessonId: string) {
  return guard(classPath(classId, "aulas"), async (actor) => {
    await deleteLesson(actor, uuid("Aula inválida").parse(lessonId));
  });
}

export async function saveRollCallAction(classId: string, lessonId: string, fd: FormData) {
  return guard(classPath(classId, `aulas/${uuid("Aula inválida").parse(lessonId)}`), async (actor) => {
    await recordAttendance(actor, lessonId, parseRollCall(fd));
    revalidatePath(classPath(classId, "aulas")); // contagem "chamada feita N/M"
  });
}

export async function createAssessmentAction(classId: string, fd: FormData) {
  return guard(classPath(classId, "notas"), async (actor) => {
    const weight = String(fd.get("weight") ?? "").replace(",", ".");
    await createAssessment(actor, classId, formData(assessment, fd, { weight }));
  });
}

export async function deleteAssessmentAction(classId: string, assessmentId: string) {
  return guard(classPath(classId, "notas"), async (actor) => {
    await deleteAssessment(actor, uuid("Avaliação inválida").parse(assessmentId));
  });
}

export async function saveGradesAction(classId: string, assessmentId: string, fd: FormData) {
  return guard(classPath(classId, "notas"), async (actor) => {
    await recordGrades(actor, uuid("Avaliação inválida").parse(assessmentId), parseGrades(fd));
  });
}
