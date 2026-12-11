import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import { accounts, users } from "@/db/schema";
import { resetDb } from "@/db/test-utils";
import { makeUser } from "@/db/test-factories";
import { ForbiddenError } from "@/server/authz";
import { DomainError } from "@/server/errors";
import { createUser, listUsers, updateUser } from "@/server/users";

beforeEach(resetDb);

const input = { name: "Bia", email: "bia@teste.dev", role: "aluno" } as const;

describe("createUser", () => {
  it("aluno e professor não criam usuários", async () => {
    for (const role of ["aluno", "professor"] as const) {
      const actor = await makeUser(role);
      await expect(createUser(actor, input)).rejects.toBeInstanceOf(ForbiddenError);
    }
    expect(await db.select().from(users)).toHaveLength(2);
  });

  it("admin cria com senha temporária de 12 caracteres e conta de credencial", async () => {
    const admin = await makeUser("admin");
    const { user, temporaryPassword } = await createUser(admin, { ...input, email: "  Bia@Teste.dev " });
    expect(temporaryPassword).toMatch(/^[^0O1lI]{12}$/);
    expect(user.mustChangePassword).toBe(true);
    expect(user.email).toBe("bia@teste.dev");
    const [acc] = await db.select().from(accounts).where(eq(accounts.userId, user.id));
    expect(acc.providerId).toBe("credential");
    expect(acc.password).toBeTruthy();
    expect(acc.password).not.toContain(temporaryPassword);
  });

  it("e-mail repetido (qualquer caixa) → erro", async () => {
    const admin = await makeUser("admin");
    await createUser(admin, input);
    await expect(createUser(admin, { ...input, email: "BIA@teste.dev" })).rejects.toThrow("E-mail já cadastrado");
    await expect(createUser(admin, input)).rejects.toBeInstanceOf(DomainError);
    expect(await db.select().from(accounts)).toHaveLength(1);
  });
});

describe("updateUser / listUsers", () => {
  it("admin altera nome e papel de outro; não altera o próprio papel", async () => {
    const admin = await makeUser("admin");
    const aluno = await makeUser("aluno");
    const u = await updateUser(admin, aluno.id, { name: "Novo", role: "professor" });
    expect([u.name, u.role]).toEqual(["Novo", "professor"]);
    await expect(updateUser(admin, admin.id, { role: "aluno" })).rejects.toThrow("Você não pode alterar o próprio papel");
    await expect(updateUser(aluno, aluno.id, { name: "X" })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("lista filtra por papel e busca; só admin", async () => {
    const admin = await makeUser("admin", { name: "Zed" });
    await makeUser("aluno", { name: "Carla Souza", email: "carla@x.dev" });
    await makeUser("professor", { name: "Paulo" });
    expect((await listUsers(admin, { role: "aluno" })).map((u) => u.name)).toEqual(["Carla Souza"]);
    expect((await listUsers(admin, { q: "CARLA@" })).map((u) => u.name)).toEqual(["Carla Souza"]);
    expect(await listUsers(admin)).toHaveLength(3);
    await expect(listUsers(await makeUser("aluno"))).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("updateUser: papel com vínculos", () => {
  it("recusa mudar papel de professor com turmas e de aluno matriculado", async () => {
    const { makeClass, makeCourse, makeSubject, enroll } = await import("@/db/test-factories");
    const admin = await makeUser("admin");
    const prof = await makeUser("professor");
    const aluno = await makeUser("aluno");
    const cls = await makeClass({ subjectId: (await makeSubject((await makeCourse()).id)).id, professorId: prof.id });
    await enroll(cls.id, aluno.id);
    await expect(updateUser(admin, prof.id, { role: "aluno" })).rejects.toThrow("Usuário é professor de turmas; reatribua antes de mudar o papel");
    await expect(updateUser(admin, aluno.id, { role: "professor" })).rejects.toThrow("Usuário está matriculado em turmas; remova as matrículas antes de mudar o papel");
    expect((await updateUser(admin, prof.id, { name: "Mesmo papel", role: "professor" })).name).toBe("Mesmo papel");
  });
});
