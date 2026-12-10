import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import { attendance, grades, lessons } from "@/db/schema";
import { resetDb } from "@/db/test-utils";
import { enroll, makeAssessment, makeClass, makeCourse, makeLesson, makeSubject, makeUser } from "@/db/test-factories";
import { unenrollStudent } from "@/server/catalog";
import { ForbiddenError } from "@/server/authz";
import { DomainError } from "@/server/errors";
import {
  type AttendanceStatus, attendanceSummary, createLesson, deleteLesson, getRollCall, listLessons, recordAttendance,
} from "@/server/lessons";

beforeEach(resetDb);

async function setup() {
  const admin = await makeUser("admin");
  const prof = await makeUser("professor");
  const other = await makeUser("professor");
  const a1 = await makeUser("aluno");
  const a2 = await makeUser("aluno");
  const outsider = await makeUser("aluno");
  const subject = await makeSubject((await makeCourse()).id);
  const cls = await makeClass({ subjectId: subject.id, professorId: prof.id });
  await enroll(cls.id, a1.id);
  await enroll(cls.id, a2.id);
  return { admin, prof, other, a1, a2, outsider, cls };
}

describe("aulas", () => {
  it("cria aula, valida data e conteúdo", async () => {
    const { prof, cls } = await setup();
    const l = await createLesson(prof, cls.id, { date: "2027-02-28", topic: "  Limites " });
    expect(l.topic).toBe("Limites");
    await expect(createLesson(prof, cls.id, { date: "2027-02-30", topic: "x" })).rejects.toThrow("Data inválida");
    await expect(createLesson(prof, cls.id, { date: "02/03/2027", topic: "x" })).rejects.toThrow("Data inválida");
    await expect(createLesson(prof, cls.id, { date: "2027-02-01", topic: "  " })).rejects.toThrow("Conteúdo deve ter entre 1 e 200 caracteres");
    await expect(createLesson(prof, cls.id, { date: "2027-02-01", topic: 5 as unknown as string })).rejects.toThrow("Conteúdo deve ter");
    await expect(createLesson(prof, cls.id, { date: null as unknown as string, topic: "x" })).rejects.toThrow("Data inválida");
    await expect(createLesson(prof, cls.id, { date: "2027-02-01", topic: "x".repeat(201) })).rejects.toBeInstanceOf(DomainError);
  });

  it("professor de outra turma, aluno e turma inexistente → Forbidden, nada gravado", async () => {
    const { other, a1, cls } = await setup();
    await expect(createLesson(other, cls.id, { date: "2027-02-01", topic: "x" })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(createLesson(a1, cls.id, { date: "2027-02-01", topic: "x" })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(createLesson(other, "nope", { date: "2027-02-01", topic: "x" })).rejects.toBeInstanceOf(ForbiddenError);
    expect(await db.select().from(lessons)).toHaveLength(0);
  });

  it("lista por data desc com contagem de chamadas; aluno matriculado vê, estranho não", async () => {
    const { prof, a1, a2, outsider, cls } = await setup();
    const l1 = await makeLesson(cls.id, "2026-03-02");
    await makeLesson(cls.id, "2026-03-09");
    await recordAttendance(prof, l1.id, [{ studentId: a1.id, status: "presente" }, { studentId: a2.id, status: "falta" }]);
    const list = await listLessons(a1, cls.id);
    expect(list.map((l) => [l.date, l.recorded])).toEqual([["2026-03-09", 0], ["2026-03-02", 2]]);
    await expect(listLessons(outsider, cls.id)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("deleteLesson apaga a chamada junto; outro professor não", async () => {
    const { prof, other, a1, cls } = await setup();
    const l = await makeLesson(cls.id);
    await recordAttendance(prof, l.id, [{ studentId: a1.id, status: "presente" }]);
    await expect(deleteLesson(other, l.id)).rejects.toBeInstanceOf(ForbiddenError);
    await deleteLesson(prof, l.id);
    expect(await db.select().from(attendance)).toHaveLength(0);
    await expect(deleteLesson(prof, l.id)).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("chamada", () => {
  it("getRollCall: matriculados com status ou null", async () => {
    const { prof, a1, a2, cls } = await setup();
    const l = await makeLesson(cls.id);
    await recordAttendance(prof, l.id, [{ studentId: a1.id, status: "falta" }]);
    const rc = await getRollCall(prof, l.id);
    expect(rc.map((r) => [r.studentId, r.status]).sort()).toEqual([[a1.id, "falta"], [a2.id, null]].sort());
  });

  it("outro professor → Forbidden e nada gravado", async () => {
    const { other, a1, cls } = await setup();
    const l = await makeLesson(cls.id);
    await expect(recordAttendance(other, l.id, [{ studentId: a1.id, status: "presente" }])).rejects.toBeInstanceOf(ForbiddenError);
    await expect(getRollCall(other, l.id)).rejects.toBeInstanceOf(ForbiddenError);
    expect(await db.select().from(attendance)).toHaveLength(0);
  });

  it("aluno não matriculado → erro e nenhuma linha", async () => {
    const { prof, a1, outsider, cls } = await setup();
    const l = await makeLesson(cls.id);
    await expect(
      recordAttendance(prof, l.id, [{ studentId: a1.id, status: "presente" }, { studentId: outsider.id, status: "falta" }]),
    ).rejects.toThrow("Aluno não matriculado nesta turma");
    expect(await db.select().from(attendance)).toHaveLength(0);
  });

  it("alunos repetidos → erro", async () => {
    const { prof, a1, cls } = await setup();
    const l = await makeLesson(cls.id);
    await expect(
      recordAttendance(prof, l.id, [{ studentId: a1.id, status: "presente" }, { studentId: a1.id, status: "falta" }]),
    ).rejects.toBeInstanceOf(DomainError);
  });

  it("status inválido → erro e nada gravado", async () => {
    const { prof, a1, cls } = await setup();
    const l = await makeLesson(cls.id);
    await expect(
      recordAttendance(prof, l.id, [{ studentId: a1.id, status: "xyz" as AttendanceStatus }]),
    ).rejects.toThrow("Status inválido");
    expect(await db.select().from(attendance)).toHaveLength(0);
  });

  it("regravar atualiza, não duplica", async () => {
    const { prof, a1, cls } = await setup();
    const l = await makeLesson(cls.id);
    await recordAttendance(prof, l.id, [{ studentId: a1.id, status: "falta" }]);
    await recordAttendance(prof, l.id, [{ studentId: a1.id, status: "presente" }]);
    const rows = await db.select().from(attendance).where(eq(attendance.lessonId, l.id));
    expect(rows.map((r) => r.status)).toEqual(["presente"]);
  });
});

describe("resumo de frequência", () => {
  it("conta dadas, faltas e justificadas à parte", async () => {
    const { prof, admin, a1, a2, cls } = await setup();
    const [l1, l2, l3] = [await makeLesson(cls.id, "2026-03-02"), await makeLesson(cls.id, "2026-03-03"), await makeLesson(cls.id, "2026-03-04")];
    await makeLesson(cls.id, "2026-03-05");
    await recordAttendance(prof, l1.id, [{ studentId: a1.id, status: "presente" }]);
    await recordAttendance(prof, l2.id, [{ studentId: a1.id, status: "falta" }]);
    await recordAttendance(prof, l3.id, [{ studentId: a1.id, status: "justificada" }]);
    expect(await attendanceSummary(a1, cls.id, a1.id)).toEqual({ given: 3, absences: 1, justified: 1 });
    expect(await attendanceSummary(admin, cls.id, a1.id)).toEqual({ given: 3, absences: 1, justified: 1 });
    await expect(attendanceSummary(a1, cls.id, a2.id)).rejects.toBeInstanceOf(ForbiddenError);
    const { outsider } = await setup();
    await expect(attendanceSummary(admin, cls.id, outsider.id)).rejects.toThrow("Aluno não matriculado nesta turma");
  });
});

describe("unenrollStudent com histórico", () => {
  it("recusa com chamada ou nota; permite sem histórico", async () => {
    const { admin, prof, a1, a2, cls } = await setup();
    const l = await makeLesson(cls.id);
    await recordAttendance(prof, l.id, [{ studentId: a1.id, status: "presente" }]);
    await expect(unenrollStudent(admin, cls.id, a1.id)).rejects.toThrow("Aluno tem notas ou frequência registradas nesta turma");
    const asm = await makeAssessment(cls.id);
    await db.insert(grades).values({ assessmentId: asm.id, studentId: a2.id, value: "8.00" });
    await expect(unenrollStudent(admin, cls.id, a2.id)).rejects.toThrow("Aluno tem notas ou frequência registradas nesta turma");
    const a3 = await makeUser("aluno");
    await enroll(cls.id, a3.id);
    await unenrollStudent(admin, cls.id, a3.id);
  });
});
