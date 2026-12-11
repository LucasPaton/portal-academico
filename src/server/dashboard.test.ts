import { beforeEach, describe, expect, it } from "vitest";
import { resetDb } from "@/db/test-utils";
import { enroll, makeAssessment, makeClass, makeCourse, makeSubject, makeUser } from "@/db/test-factories";
import { recordGrades } from "@/server/grades";
import { makeLesson } from "@/db/test-factories";
import { recordAttendance } from "@/server/lessons";
import { dashboardIndicators } from "@/server/dashboard";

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

  it("professor: alunos em recuperação", async () => {
    const prof = await makeUser("professor");
    const a = await makeUser("aluno");
    const b = await makeUser("aluno");
    const sub = await makeSubject((await makeCourse()).id);
    const c = await makeClass({ subjectId: sub.id, professorId: prof.id });
    await enroll(c.id, a.id);
    await enroll(c.id, b.id);
    const as = await makeAssessment(c.id);
    await recordGrades(prof, as.id, [{ studentId: a.id, value: 3 }, { studentId: b.id, value: 9 }]);
    expect((await dashboardIndicators(prof)).map((i) => [i.label, i.value])).toContainEqual(["Alunos em recuperação", "1"]);
  });
});
