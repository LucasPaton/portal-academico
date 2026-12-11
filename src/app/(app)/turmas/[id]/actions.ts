"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { formData, grade, guard, num } from "@/server/action";
import { DomainError } from "@/server/errors";
import { createAssessment, deleteAssessment, recordGrades } from "@/server/grades";
import { createLesson, deleteLesson, recordAttendance } from "@/server/lessons";

const uuid = (m: string) => z.uuid(m);
const lesson = z.object({ date: z.string().min(1, "Informe a data"), topic: z.string() });
const assessment = z.object({ name: z.string(), weight: num("Peso inválido"), kind: z.enum(["regular", "recuperacao"], "Tipo inválido") });
const status = z.enum(["presente", "falta", "justificada"], "Status inválido");

/** Campos `prefix[<id>]` do FormData → pares [id, valor]. */
function bracketed(fd: FormData, prefix: string) {
  const out: [string, string][] = [];
  for (const [k, v] of fd) {
    const m = k.match(new RegExp(`^${prefix}\[(.+)\]$`));
    if (m && typeof v === "string") out.push([m[1], v]);
  }
  return out;
}

export async function createLessonAction(classId: string, fd: FormData) {
  return guard(`/turmas/${classId}/aulas`, async (actor) => {
    uuid("Turma inválida").parse(classId);
    await createLesson(actor, classId, formData(lesson, fd));
  });
}

export async function deleteLessonAction(classId: string, lessonId: string) {
  return guard(`/turmas/${classId}/aulas`, async (actor) => {
    await deleteLesson(actor, uuid("Aula inválida").parse(lessonId));
  });
}

export async function saveRollCallAction(classId: string, lessonId: string, fd: FormData) {
  return guard(`/turmas/${classId}/aulas/${lessonId}`, async (actor) => {
    revalidatePath(`/turmas/${classId}/aulas`);
    const entries = bracketed(fd, "status").map(([studentId, s]) => ({
      studentId: uuid("Aluno inválido").parse(studentId),
      status: status.parse(s),
    }));
    await recordAttendance(actor, uuid("Aula inválida").parse(lessonId), entries);
  });
}

export async function createAssessmentAction(classId: string, fd: FormData) {
  return guard(`/turmas/${classId}/notas`, async (actor) => {
    const weight = String(fd.get("weight") ?? "").replace(",", ".");
    await createAssessment(actor, classId, formData(assessment, fd, { weight }));
  });
}

export async function deleteAssessmentAction(classId: string, assessmentId: string) {
  return guard(`/turmas/${classId}/notas`, async (actor) => {
    await deleteAssessment(actor, uuid("Avaliação inválida").parse(assessmentId));
  });
}

export async function saveGradesAction(classId: string, assessmentId: string, fd: FormData) {
  return guard(`/turmas/${classId}/notas`, async (actor) => {
    const entries = bracketed(fd, "grade").map(([studentId, raw]) => {
      const r = grade().safeParse(raw);
      if (!r.success) throw new DomainError(r.error.issues[0].message);
      return { studentId, value: r.data };
    });
    await recordGrades(actor, uuid("Avaliação inválida").parse(assessmentId), entries);
  });
}
