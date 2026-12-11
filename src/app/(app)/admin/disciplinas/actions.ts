"use server";

import { z } from "zod";
import { createSubject } from "@/server/catalog";
import { guard, formData, num } from "@/server/action";

const subject = z.object({
  courseId: z.uuid("Selecione o curso"),
  name: z.string().trim().min(1, "Informe o nome"),
  workloadHours: num("Carga horária inválida"),
});

export async function createSubjectAction(fd: FormData) {
  return guard("/admin/disciplinas", async (actor) => void (await createSubject(actor, formData(subject, fd))));
}
