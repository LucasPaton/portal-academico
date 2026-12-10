"use server";

import { z } from "zod";
import { createSubject } from "@/server/catalog";
import { guard, formData } from "@/server/action";

const subject = z.object({
  courseId: z.string().min(1, "Selecione o curso"),
  name: z.string().trim().min(1, "Informe o nome"),
  workloadHours: z.coerce.number("Carga horária inválida"),
});

export async function createSubjectAction(fd: FormData) {
  return guard("/admin/disciplinas", async (actor) => void (await createSubject(actor, formData(subject, fd))));
}
