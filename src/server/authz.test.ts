import { beforeEach, describe, expect, it } from "vitest";
import { enroll, makeClass, makeCourse, makeSubject, makeUser } from "@/db/test-factories";
import { resetDb } from "@/db/test-utils";
import { assertClassAccess, canAccessClass, canManageClass, ForbiddenError, requireRole } from "@/server/authz";

beforeEach(resetDb);

async function setup() {
  const prof = await makeUser("professor");
  const outro = await makeUser("professor");
  const admin = await makeUser("admin");
  const aluno = await makeUser("aluno");
  const alheio = await makeUser("aluno");
  const subject = await makeSubject((await makeCourse()).id);
  const turma = await makeClass({ subjectId: subject.id, professorId: prof.id });
  await enroll(turma.id, aluno.id);
  return { prof, outro, admin, aluno, alheio, turma };
}

describe("requireRole", () => {
  it("lança para papel não permitido e passa para permitido", async () => {
    const { aluno, admin } = await setup();
    expect(() => requireRole(aluno, "admin")).toThrow(ForbiddenError);
    expect(() => requireRole(admin, "admin", "professor")).not.toThrow();
  });
});

describe("acesso à turma", () => {
  it("canAccessClass por papel e vínculo", async () => {
    const { prof, outro, admin, aluno, alheio, turma } = await setup();
    expect(await canAccessClass(admin, turma.id)).toBe(true);
    expect(await canAccessClass(prof, turma.id)).toBe(true);
    expect(await canAccessClass(outro, turma.id)).toBe(false);
    expect(await canAccessClass(aluno, turma.id)).toBe(true);
    expect(await canAccessClass(alheio, turma.id)).toBe(false);
    expect(await canAccessClass(admin, "inexistente")).toBe(false);
  });

  it("canManageClass: aluno nunca; dono e admin sim", async () => {
    const { prof, outro, admin, aluno, turma } = await setup();
    expect(await canManageClass(aluno, turma.id)).toBe(false);
    expect(await canManageClass(prof, turma.id)).toBe(true);
    expect(await canManageClass(outro, turma.id)).toBe(false);
    expect(await canManageClass(admin, turma.id)).toBe(true);
  });

  it("assertClassAccess lança Forbidden", async () => {
    const { alheio, aluno, turma } = await setup();
    await expect(assertClassAccess(alheio, turma.id)).rejects.toThrow(ForbiddenError);
    await expect(assertClassAccess(aluno, turma.id)).resolves.toBeUndefined();
  });
});
