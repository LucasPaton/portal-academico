"use server";

import { z } from "zod";
import { createClass, enrollStudent, unenrollStudent } from "@/server/catalog";
import { guard, formData } from "@/server/action";

const klass = z.object({
  subjectId: z.string().min(1, "Selecione a disciplina"),
  professorId: z.string().min(1, "Selecione o professor"),
  term: z.string().trim().min(1, "Informe o período"),
  name: z.string().trim().min(1, "Informe o nome"),
});
const enrollment = z.object({ classId: z.string(), studentId: z.string().min(1, "Selecione o aluno") });

export async function createClassAction(fd: FormData) {
  return guard("/admin/turmas", async (actor) => void (await createClass(actor, formData(klass, fd))));
}

export async function enrollStudentAction(fd: FormData) {
  return guard("/turmas", async (actor) => {
    const { classId, studentId } = formData(enrollment, fd);
    await enrollStudent(actor, classId, studentId);
  });
}

export async function unenrollStudentAction(classId: string, studentId: string) {
  return guard("/turmas", (actor) => unenrollStudent(actor, classId, studentId));
}
