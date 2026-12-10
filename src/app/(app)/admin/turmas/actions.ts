"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClass, enrollStudent, unenrollStudent } from "@/server/catalog";
import { guard, formData } from "@/server/action";

const klass = z.object({
  subjectId: z.uuid("Selecione a disciplina"),
  professorId: z.uuid("Selecione o professor"),
  term: z.string().trim().min(1, "Informe o período"),
  name: z.string().trim().min(1, "Informe o nome"),
});
const ids = z.object({ classId: z.uuid("Turma inválida"), studentId: z.uuid("Selecione o aluno") });

export async function createClassAction(fd: FormData) {
  return guard("/admin/turmas", async (actor) => void (await createClass(actor, formData(klass, fd))));
}

export async function enrollStudentAction(fd: FormData) {
  return guard("/turmas", async (actor) => {
    const { classId, studentId } = formData(ids, fd);
    await enrollStudent(actor, classId, studentId);
    revalidatePath(`/turmas/${classId}`);
  });
}

export async function unenrollStudentAction(classId: string, studentId: string) {
  return guard("/turmas", async (actor) => {
    const a = formData(ids, new FormData(), { classId, studentId });
    await unenrollStudent(actor, a.classId, a.studentId);
    revalidatePath(`/turmas/${a.classId}`);
  });
}
