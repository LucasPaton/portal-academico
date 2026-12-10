"use server";

import { z } from "zod";
import { guard, formData } from "@/server/action";
import { createUser, updateUser } from "@/server/users";

const role = z.enum(["admin", "professor", "aluno"], "Selecione o papel");
const create = z.object({ name: z.string().trim().min(1, "Informe o nome"), email: z.string().trim().pipe(z.email("E-mail inválido")), role });
const update = z.object({ id: z.uuid("Usuário inválido"), name: z.string().trim().min(1, "Informe o nome"), role });

export async function createUserAction(fd: FormData) {
  return guard("/admin/usuarios", async (actor) => {
    const { temporaryPassword } = await createUser(actor, formData(create, fd));
    return { temporaryPassword };
  });
}

export async function updateUserAction(fd: FormData) {
  return guard("/admin/usuarios", async (actor) => {
    const { id, ...rest } = formData(update, fd);
    await updateUser(actor, id, rest);
  });
}
