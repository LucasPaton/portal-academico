"use server";

import { z } from "zod";
import { createCourse, updateCourse } from "@/server/catalog";
import { guard, formData } from "@/server/action";

const num = (msg: string) => z.coerce.number(msg);
const course = z.object({
  name: z.string().trim().min(1, "Informe o nome"),
  minAverage: num("Média mínima inválida"),
  minRecoveryGrade: num("Nota de recuperação inválida"),
  minAttendancePct: num("Frequência mínima inválida"),
});

export async function createCourseAction(fd: FormData) {
  return guard("/admin/cursos", async (actor) => void (await createCourse(actor, formData(course, fd))));
}

export async function updateCourseAction(fd: FormData) {
  return guard("/admin/cursos", async (actor) => {
    const { id, ...rest } = formData(course.extend({ id: z.string() }), fd);
    await updateCourse(actor, id, rest);
  });
}
