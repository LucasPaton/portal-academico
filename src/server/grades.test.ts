import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import { attendance, courses, grades } from "@/db/schema";
import { resetDb } from "@/db/test-utils";
import { enroll, makeClass, makeCourse, makeLesson, makeSubject, makeUser } from "@/db/test-factories";
import { ForbiddenError } from "@/server/authz";
import { DomainError } from "@/server/errors";
import {
  createAssessment, deleteAssessment, gradebook, recordGrades, reportCard, studentStanding,
} from "@/server/grades";

beforeEach(resetDb);

async function setup(courseOverrides: Partial<typeof courses.$inferInsert> = {}) {
  const admin = await makeUser("admin");
  const prof = await makeUser("professor");
  const other = await makeUser("professor");
  const a1 = await makeUser("aluno", { name: "Bruno" });
  const a2 = await makeUser("aluno", { name: "Ana" });
  const outsider = await makeUser("aluno");
  const course = await makeCourse();
  if (Object.keys(courseOverrides).length) await db.update(courses).set(courseOverrides).where(eq(courses.id, course.id));
  const subject = await makeSubject(course.id);
  const cls = await makeClass({ subjectId: subject.id, professorId: prof.id });
  await enroll(cls.id, a1.id);
  await enroll(cls.id, a2.id);
  return { admin, prof, other, a1, a2, outsider, cls, subject };
}

describe("avaliações", () => {
  it("cria com validação e normaliza o nome", async () => {
    const { prof, cls } = await setup();
    const a = await createAssessment(prof, cls.id, { name: "  P1 ", weight: 2, kind: "regular" });
    expect(a.name).toBe("P1");
    const bad = (i: object) => createAssessment(prof, cls.id, { name: "x", weight: 1, kind: "regular", ...i });
    await expect(bad({ name: "  " })).rejects.toThrow("Nome deve ter entre 1 e 100 caracteres");
    await expect(bad({ name: "x".repeat(101) })).rejects.toThrow("Nome deve ter entre 1 e 100 caracteres");
    for (const w of [0, -1, 10.01, 1.555, NaN, Infinity, "2"]) {
      await expect(bad({ weight: w })).rejects.toThrow("Peso deve estar entre 0,01 e 10");
    }
    await expect(bad({ date: "2027-02-30" })).rejects.toThrow("Data inválida");
    await expect(bad({ kind: "x" })).rejects.toBeInstanceOf(DomainError);
  });

  it("segunda recuperação é rejeitada; outro professor e aluno não criam", async () => {
    const { prof, other, a1, cls } = await setup();
    await createAssessment(prof, cls.id, { name: "Rec", weight: 1, kind: "recuperacao" });
    await expect(createAssessment(prof, cls.id, { name: "Rec2", weight: 1, kind: "recuperacao" })).rejects.toThrow(
      "Esta turma já tem prova de recuperação",
    );
    await expect(createAssessment(other, cls.id, { name: "P", weight: 1, kind: "regular" })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(createAssessment(a1, cls.id, { name: "P", weight: 1, kind: "regular" })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("deleteAssessment: gestor apaga (notas em cascata); outro professor não", async () => {
    const { prof, other, a1, cls } = await setup();
    const a = await createAssessment(prof, cls.id, { name: "P1", weight: 1, kind: "regular" });
    await recordGrades(prof, a.id, [{ studentId: a1.id, value: 5 }]);
    await expect(deleteAssessment(other, a.id)).rejects.toBeInstanceOf(ForbiddenError);
    await deleteAssessment(prof, a.id);
    expect(await db.select().from(grades)).toHaveLength(0);
    await expect(deleteAssessment(prof, a.id)).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("notas", () => {
  it("professor de outra turma não grava nada", async () => {
    const { prof, other, a1, cls } = await setup();
    const a = await createAssessment(prof, cls.id, { name: "P1", weight: 1, kind: "regular" });
    await expect(recordGrades(other, a.id, [{ studentId: a1.id, value: 5 }])).rejects.toBeInstanceOf(ForbiddenError);
    expect(await db.select().from(grades)).toHaveLength(0);
  });

  it("valida valores, duplicados e matrícula antes de gravar", async () => {
    const { prof, a1, a2, outsider, cls } = await setup();
    const a = await createAssessment(prof, cls.id, { name: "P1", weight: 1, kind: "regular" });
    await expect(recordGrades(prof, a.id, [{ studentId: a1.id, value: 11 }])).rejects.toThrow("Nota deve estar entre 0 e 10");
    await expect(recordGrades(prof, a.id, [{ studentId: a1.id, value: -1 }])).rejects.toThrow("Nota deve estar entre 0 e 10");
    await expect(recordGrades(prof, a.id, [{ studentId: a1.id, value: NaN }])).rejects.toThrow("Nota deve estar entre 0 e 10");
    await expect(recordGrades(prof, a.id, [{ studentId: a1.id, value: "7" as unknown as number }])).rejects.toThrow(
      "Nota deve estar entre 0 e 10",
    );
    await expect(recordGrades(prof, a.id, [{ studentId: a1.id, value: 7.555 }])).rejects.toThrow(
      "Nota deve ter no máximo 2 casas decimais",
    );
    await expect(
      recordGrades(prof, a.id, [{ studentId: a1.id, value: 5 }, { studentId: a1.id, value: 6 }]),
    ).rejects.toBeInstanceOf(DomainError);
    await expect(
      recordGrades(prof, a.id, [{ studentId: a2.id, value: 5 }, { studentId: outsider.id, value: 6 }]),
    ).rejects.toThrow("Aluno não matriculado nesta turma");
    expect(await db.select().from(grades)).toHaveLength(0);
  });

  it("upsert atualiza e null apaga", async () => {
    const { prof, a1, cls } = await setup();
    const a = await createAssessment(prof, cls.id, { name: "P1", weight: 1, kind: "regular" });
    await recordGrades(prof, a.id, [{ studentId: a1.id, value: 5 }]);
    await recordGrades(prof, a.id, [{ studentId: a1.id, value: 7.25 }]);
    const rows = await db.select().from(grades);
    expect(rows).toHaveLength(1);
    expect(Number(rows[0].value)).toBe(7.25);
    await recordGrades(prof, a.id, [{ studentId: a1.id, value: null }]);
    expect(await db.select().from(grades)).toHaveLength(0);
  });
});

describe("gradebook e situação", () => {
  it("pesos 2/3 e notas 6/8 → média 7.2, aprovado; linhas por nome", async () => {
    const { prof, a1, a2, cls } = await setup();
    const p1 = await createAssessment(prof, cls.id, { name: "P1", weight: 2, kind: "regular", date: "2026-03-01" });
    const p2 = await createAssessment(prof, cls.id, { name: "P2", weight: 3, kind: "regular", date: "2026-04-01" });
    await createAssessment(prof, cls.id, { name: "Rec", weight: 1, kind: "recuperacao", date: "2026-01-01" });
    await recordGrades(prof, p1.id, [{ studentId: a1.id, value: 6 }]);
    await recordGrades(prof, p2.id, [{ studentId: a1.id, value: 8 }]);
    const gb = await gradebook(prof, cls.id);
    expect(gb.assessments.map((x) => x.name)).toEqual(["P1", "P2", "Rec"]);
    expect(gb.assessments[0]).toEqual({ id: p1.id, name: "P1", kind: "regular", weight: 2 });
    expect(gb.rows.map((r) => r.student.name)).toEqual(["Ana", "Bruno"]);
    const bruno = gb.rows[1];
    expect(bruno.student.id).toBe(a1.id);
    expect(bruno.grades[p1.id]).toBe(6);
    expect(bruno.standing.average).toBe(7.2);
    expect(bruno.standing.status).toBe("aprovado");
    expect(gb.rows[0].student.id).toBe(a2.id);
    expect(gb.rows[0].grades[p1.id]).toBeNull();
    expect(gb.rows[0].standing.status).toBe("cursando");
  });

  it("recuperação define nota final e situação", async () => {
    const { prof, a1, cls } = await setup();
    const p1 = await createAssessment(prof, cls.id, { name: "P1", weight: 1, kind: "regular" });
    const rec = await createAssessment(prof, cls.id, { name: "Rec", weight: 1, kind: "recuperacao" });
    await recordGrades(prof, p1.id, [{ studentId: a1.id, value: 4 }]);
    expect((await studentStanding(prof, cls.id, a1.id)).standing.status).toBe("recuperacao");
    await recordGrades(prof, rec.id, [{ studentId: a1.id, value: 8 }]);
    const s = await studentStanding(prof, cls.id, a1.id);
    expect(s.standing.finalGrade).toBe(6);
    expect(s.standing.status).toBe("aprovado");
    expect(s.grades).toEqual([
      { assessmentId: p1.id, name: "P1", kind: "regular", weight: 1, value: 4 },
      { assessmentId: rec.id, name: "Rec", kind: "recuperacao", weight: 1, value: 8 },
    ]);
    await recordGrades(prof, rec.id, [{ studentId: a1.id, value: 5 }]);
    expect((await studentStanding(prof, cls.id, a1.id)).standing.status).toBe("reprovado_nota");
  });

  it("minAverage do curso muda a situação", async () => {
    const { prof, a1, cls } = await setup({ minAverage: "6.00" });
    const p1 = await createAssessment(prof, cls.id, { name: "P1", weight: 1, kind: "regular" });
    await recordGrades(prof, p1.id, [{ studentId: a1.id, value: 6.5 }]);
    expect((await studentStanding(prof, cls.id, a1.id)).standing.status).toBe("aprovado");
  });

  it("frequência entra na situação (agregada, sem N+1)", async () => {
    const { prof, a1, a2, cls } = await setup();
    const p1 = await createAssessment(prof, cls.id, { name: "P1", weight: 1, kind: "regular" });
    await recordGrades(prof, p1.id, [{ studentId: a1.id, value: 9 }, { studentId: a2.id, value: 9 }]);
    const l1 = await makeLesson(cls.id, "2026-03-02");
    const l2 = await makeLesson(cls.id, "2026-03-03");
    await db.insert(attendance).values([
      { lessonId: l1.id, studentId: a1.id, status: "falta" },
      { lessonId: l2.id, studentId: a1.id, status: "falta" },
      { lessonId: l1.id, studentId: a2.id, status: "presente" },
      { lessonId: l2.id, studentId: a2.id, status: "justificada" },
    ]);
    const gb = await gradebook(prof, cls.id);
    expect(gb.rows[0].standing.status).toBe("aprovado"); // Ana
    expect(gb.rows[1].standing.status).toBe("reprovado_falta"); // Bruno
  });

  it("autorização", async () => {
    const { prof, other, a1, a2, outsider, admin, cls } = await setup();
    await expect(gradebook(a1, cls.id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(gradebook(other, cls.id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(gradebook(prof, "inexistente")).rejects.toBeInstanceOf(ForbiddenError);
    expect((await gradebook(admin, cls.id)).rows).toHaveLength(2);
    // studentStanding
    expect((await studentStanding(a1, cls.id, a1.id)).standing.status).toBe("cursando");
    await expect(studentStanding(a1, cls.id, a2.id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(studentStanding(outsider, cls.id, outsider.id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(studentStanding(other, cls.id, a1.id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(studentStanding(prof, cls.id, outsider.id)).rejects.toThrow("Aluno não matriculado nesta turma");
  });
});

describe("boletim", () => {
  it("só turmas matriculadas, só aluno", async () => {
    const { prof, a1, cls, subject } = await setup();
    const otherCls = await makeClass({ subjectId: subject.id, professorId: prof.id });
    const p1 = await createAssessment(prof, cls.id, { name: "P1", weight: 1, kind: "regular" });
    await recordGrades(prof, p1.id, [{ studentId: a1.id, value: 9 }]);
    const rc = await reportCard(a1);
    expect(rc).toHaveLength(1);
    expect(rc[0]).toMatchObject({
      classId: cls.id,
      subjectName: subject.name,
      className: cls.name,
      term: "2026.1",
      professorName: prof.name,
    });
    expect(rc[0].standing.status).toBe("aprovado");
    expect(rc.some((r) => r.classId === otherCls.id)).toBe(false);
    await expect(reportCard(prof)).rejects.toBeInstanceOf(ForbiddenError);
  });
});
