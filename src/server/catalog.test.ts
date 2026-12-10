import { beforeEach, describe, expect, it } from "vitest";
import { resetDb } from "@/db/test-utils";
import { enroll, makeClass, makeCourse, makeSubject, makeUser } from "@/db/test-factories";
import { ForbiddenError } from "@/server/authz";
import {
  createClass, createCourse, createSubject, enrollStudent, getClassDetail, listMyClasses, unenrollStudent, updateCourse,
} from "@/server/catalog";

beforeEach(resetDb);

async function setup() {
  const admin = await makeUser("admin");
  const prof = await makeUser("professor");
  const aluno = await makeUser("aluno");
  const course = await makeCourse();
  const subject = await makeSubject(course.id);
  return { admin, prof, aluno, course, subject };
}

describe("cursos e disciplinas", () => {
  it("cria e atualiza curso; valida faixas", async () => {
    const { admin } = await setup();
    const c = await createCourse(admin, { name: "Direito" });
    expect(c.minAverage).toBe("7.00");
    const u = await updateCourse(admin, c.id, { minAverage: 6.5, minAttendancePct: 80 });
    expect([u.minAverage, u.minAttendancePct]).toEqual(["6.50", 80]);
    await expect(updateCourse(admin, c.id, { minAverage: 11 })).rejects.toThrow();
    await expect(updateCourse(admin, c.id, { minAttendancePct: 101 })).rejects.toThrow();
    await expect(createCourse(admin, { name: "Direito" })).rejects.toThrow("Já existe um curso com esse nome");
  });

  it("só admin cria curso e disciplina", async () => {
    const { prof, course } = await setup();
    await expect(createCourse(prof, { name: "X" })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(createSubject(prof, { courseId: course.id, name: "Y", workloadHours: 40 })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("disciplina repetida no curso → erro", async () => {
    const { admin, course } = await setup();
    await createSubject(admin, { courseId: course.id, name: "Cálculo", workloadHours: 60 });
    await expect(createSubject(admin, { courseId: course.id, name: "Cálculo", workloadHours: 60 })).rejects.toThrow(
      "Já existe uma disciplina com esse nome neste curso",
    );
  });
});

describe("turmas e matrículas", () => {
  it("createClass exige professor", async () => {
    const { admin, aluno, prof, subject } = await setup();
    await expect(createClass(admin, { subjectId: subject.id, professorId: aluno.id, term: "2026.1", name: "A" })).rejects.toThrow();
    const c = await createClass(admin, { subjectId: subject.id, professorId: prof.id, term: "2026.1", name: "A" });
    expect(c.professorId).toBe(prof.id);
  });

  it("enrollStudent exige aluno e não duplica", async () => {
    const { admin, aluno, prof, subject } = await setup();
    const cls = await makeClass({ subjectId: subject.id, professorId: prof.id });
    await expect(enrollStudent(admin, cls.id, prof.id)).rejects.toThrow();
    await enrollStudent(admin, cls.id, aluno.id);
    await expect(enrollStudent(admin, cls.id, aluno.id)).rejects.toThrow("Aluno já matriculado nesta turma");
    await unenrollStudent(admin, cls.id, aluno.id);
    await enrollStudent(admin, cls.id, aluno.id);
    await expect(enrollStudent(prof, cls.id, aluno.id)).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("listMyClasses / getClassDetail", () => {
  it("cada papel vê o seu conjunto", async () => {
    const { admin, prof, aluno, subject } = await setup();
    const outroProf = await makeUser("professor");
    const mine = await makeClass({ subjectId: subject.id, professorId: prof.id });
    const other = await makeClass({ subjectId: subject.id, professorId: outroProf.id });
    await enroll(other.id, aluno.id);
    expect((await listMyClasses(prof)).map((c) => c.id)).toEqual([mine.id]);
    expect((await listMyClasses(aluno)).map((c) => c.id)).toEqual([other.id]);
    expect(await listMyClasses(admin)).toHaveLength(2);
  });

  it("detalhe: não matriculado → Forbidden; aluno não vê e-mails dos colegas", async () => {
    const { admin, prof, aluno, subject } = await setup();
    const colega = await makeUser("aluno", { name: "Colega", email: "colega@x.dev" });
    const cls = await makeClass({ subjectId: subject.id, professorId: prof.id });
    await expect(getClassDetail(aluno, cls.id)).rejects.toBeInstanceOf(ForbiddenError);
    await enroll(cls.id, aluno.id);
    await enroll(cls.id, colega.id);
    const asAluno = await getClassDetail(aluno, cls.id);
    expect(asAluno.students.map((s) => s.name).sort()).toEqual([aluno.name, "Colega"].sort());
    expect(JSON.stringify(asAluno)).not.toContain("colega@x.dev");
    expect(asAluno.professorName).toBe(prof.name);
    const asProf = await getClassDetail(prof, cls.id);
    expect(asProf.students.find((s) => s.name === "Colega")?.email).toBe("colega@x.dev");
    expect((await getClassDetail(admin, cls.id)).subject.id).toBe(subject.id);
  });
});

describe("correções", () => {
  it("matricular em turma inexistente → erro; listPeople ignora arquivados", async () => {
    const { admin, aluno } = await setup();
    await expect(enrollStudent(admin, crypto.randomUUID(), aluno.id)).rejects.toThrow("Turma não encontrada");
    await makeUser("aluno", { archivedAt: new Date() });
    const { listPeople } = await import("@/server/catalog");
    expect((await listPeople(admin, "aluno")).map((p) => p.id)).toEqual([aluno.id]);
  });

  it("frequência fracionada é recusada", async () => {
    const { admin, course } = await setup();
    await expect(updateCourse(admin, course.id, { minAttendancePct: 75.5 })).rejects.toThrow("inteiro");
  });
});
