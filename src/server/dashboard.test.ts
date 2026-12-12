import { beforeEach, describe, expect, it } from "vitest";
import { resetDb } from "@/db/test-utils";
import { enroll, makeAssessment, makeClass, makeLesson, makeCourse, makeSubject, makeUser } from "@/db/test-factories";
import { recordGrades } from "@/server/grades";
import { recordAttendance } from "@/server/lessons";
import { dashboardCharts, dashboardIndicators } from "@/server/dashboard";

beforeEach(resetDb);

const values = async (u: Parameters<typeof dashboardIndicators>[0]) => (await dashboardIndicators(u)).map((i) => i.value);

describe("dashboardIndicators", () => {
  it("conta por papel", async () => {
    const admin = await makeUser("admin");
    const prof = await makeUser("professor");
    const a1 = await makeUser("aluno");
    const a2 = await makeUser("aluno");
    await makeUser("aluno", { archivedAt: new Date() });
    const s1 = await makeSubject((await makeCourse()).id);
    const s2 = await makeSubject((await makeCourse()).id);
    const c1 = await makeClass({ subjectId: s1.id, professorId: prof.id });
    const c2 = await makeClass({ subjectId: s2.id, professorId: prof.id });
    await makeClass({ subjectId: s1.id, professorId: (await makeUser("professor")).id });
    await enroll(c1.id, a1.id);
    await enroll(c2.id, a1.id);
    await enroll(c2.id, a2.id);

    expect(await values(admin)).toEqual(["2", "3", "2"]);
    expect(await values(prof)).toEqual(["2", "2", "0"]);
    expect(await values(a1)).toEqual(["2", "2", "—"]);
    expect(await values(a2)).toEqual(["1", "1", "—"]);
  });

  it("aluno: frequência média das turmas com aula dada", async () => {
    const prof = await makeUser("professor");
    const a = await makeUser("aluno");
    const sub = await makeSubject((await makeCourse()).id);
    const c1 = await makeClass({ subjectId: sub.id, professorId: prof.id });
    const c2 = await makeClass({ subjectId: sub.id, professorId: prof.id });
    await makeClass({ subjectId: sub.id, professorId: prof.id });
    await enroll(c1.id, a.id);
    await enroll(c2.id, a.id);
    for (let i = 0; i < 5; i++) {
      const l = await makeLesson(c1.id, `2026-03-0${i + 1}`);
      await recordAttendance(prof, l.id, [{ studentId: a.id, status: i === 0 ? "falta" : "presente" }]);
    }
    const l2 = await makeLesson(c2.id);
    await recordAttendance(prof, l2.id, [{ studentId: a.id, status: "presente" }]);
    expect((await values(a))[2]).toBe("90,0%");
  });

  it("professor: alunos em risco", async () => {
    const prof = await makeUser("professor");
    const a = await makeUser("aluno");
    const b = await makeUser("aluno");
    const sub = await makeSubject((await makeCourse()).id);
    const c = await makeClass({ subjectId: sub.id, professorId: prof.id });
    await enroll(c.id, a.id);
    await enroll(c.id, b.id);
    const as = await makeAssessment(c.id);
    await recordGrades(prof, as.id, [{ studentId: a.id, value: 3 }, { studentId: b.id, value: 9 }]);
    expect((await dashboardIndicators(prof)).map((i) => [i.label, i.value])).toContainEqual(["Alunos em risco", "1"]);
  });
});

const byName = <T extends { name: string }>(xs: T[]) => xs.sort((a, b) => a.name.localeCompare(b.name));

describe("dashboardCharts", () => {
  async function cenario() {
    const admin = await makeUser("admin");
    const prof = await makeUser("professor");
    const outro = await makeUser("professor");
    const [a1, a2, a3] = [await makeUser("aluno"), await makeUser("aluno"), await makeUser("aluno")];
    const cA = await makeCourse();
    const cB = await makeCourse();
    const sA = await makeSubject(cA.id);
    const sB = await makeSubject(cB.id);
    const c1 = await makeClass({ subjectId: sA.id, professorId: prof.id });
    const c2 = await makeClass({ subjectId: sB.id, professorId: prof.id });
    const c3 = await makeClass({ subjectId: sA.id, professorId: outro.id });
    await enroll(c1.id, a1.id);
    await enroll(c2.id, a1.id);
    await enroll(c2.id, a2.id);
    await enroll(c3.id, a3.id);
    await recordGrades(prof, (await makeAssessment(c1.id)).id, [{ studentId: a1.id, value: 3 }]);
    await recordGrades(prof, (await makeAssessment(c2.id)).id, [
      { studentId: a1.id, value: 8 },
      { studentId: a2.id, value: 6 },
    ]);
    const l = await makeLesson(c2.id);
    await recordAttendance(prof, l.id, [
      { studentId: a1.id, status: "presente" },
      { studentId: a2.id, status: "falta" },
    ]);
    return { admin, prof, a1, a2, cA, cB, sA, sB, c1, c2 };
  }

  it("admin: alunos por curso e situação das matrículas", async () => {
    const { admin, cA, cB } = await cenario();
    const d = await dashboardCharts(admin);
    if (d.role !== "admin") throw new Error("papel");
    expect(d.studentsPerCourse).toHaveLength(2);
    expect(d.studentsPerCourse).toContainEqual({ name: cA.name, alunos: 2 });
    expect(d.studentsPerCourse).toContainEqual({ name: cB.name, alunos: 2 });
    expect(d.statusDistribution.map((s) => [s.status, s.total])).toEqual([
      ["aprovado", 1],
      ["recuperacao", 1],
      ["reprovado_nota", 0],
      ["reprovado_falta", 1],
      ["cursando", 1],
    ]);
    expect(d.statusDistribution[1].label).toBe("Recuperação");
  });

  it("professor: só as próprias turmas, médias, frequência e alunos em risco", async () => {
    const { prof, a1, a2, sA, sB, c1, c2 } = await cenario();
    const d = await dashboardCharts(prof);
    if (d.role !== "professor") throw new Error("papel");
    expect(d.classes).toEqual(byName([
      { name: `${sA.name} · ${c1.name}`, media: 3, frequencia: null },
      { name: `${sB.name} · ${c2.name}`, media: 7, frequencia: 50 },
    ]));
    expect(d.atRisk).toEqual(
      expect.arrayContaining([
        { student: a1.name, className: `${sA.name} · ${c1.name}`, status: "recuperacao" },
        { student: a2.name, className: `${sB.name} · ${c2.name}`, status: "reprovado_falta" },
      ]),
    );
    expect(d.atRisk).toHaveLength(2);
  });

  it("aluno: média e frequência por disciplina", async () => {
    const { a1, sA, sB } = await cenario();
    const d = await dashboardCharts(a1);
    if (d.role !== "aluno") throw new Error("papel");
    expect(d.subjects).toEqual(byName([
      { name: sA.name, media: 3, frequencia: null },
      { name: sB.name, media: 8, frequencia: 100 },
    ]));
  });
});
