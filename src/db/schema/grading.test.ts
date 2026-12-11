import { eq } from "drizzle-orm";
import { db } from "@/db";
import { assessments, attendance, classes, grades, lessons } from "@/db/schema";
import { resetDb } from "@/db/test-utils";
import {
  enroll,
  makeAssessment,
  makeClass,
  makeCourse,
  makeLesson,
  makeSubject,
  makeUser,
} from "@/db/test-factories";

async function seed() {
  const prof = await makeUser("professor");
  const aluno = await makeUser("aluno");
  const subject = await makeSubject((await makeCourse()).id);
  const turma = await makeClass({ subjectId: subject.id, professorId: prof.id });
  await enroll(turma.id, aluno.id);
  return { aluno, turma };
}

describe("esquema de notas e chamada", () => {
  beforeEach(resetDb);

  it("rejeita chamada duplicada (mesma aula e aluno)", async () => {
    const { aluno, turma } = await seed();
    const aula = await makeLesson(turma.id);
    await db.insert(attendance).values({ lessonId: aula.id, studentId: aluno.id, status: "presente" });
    await expect(
      db.insert(attendance).values({ lessonId: aula.id, studentId: aluno.id, status: "falta" }),
    ).rejects.toThrow();
  });

  it("rejeita nota 10,5 pelo CHECK", async () => {
    const { aluno, turma } = await seed();
    const av = await makeAssessment(turma.id);
    await expect(
      db.insert(grades).values({ assessmentId: av.id, studentId: aluno.id, value: "10.50" }),
    ).rejects.toThrow();
  });

  it("rejeita peso zero pelo CHECK", async () => {
    const { turma } = await seed();
    await expect(makeAssessment(turma.id, { weight: "0" })).rejects.toThrow();
  });

  it("rejeita peso 10,5 e aceita peso 10", async () => {
    const { turma } = await seed();
    await expect(makeAssessment(turma.id, { weight: "10.50" })).rejects.toThrow();
    await makeAssessment(turma.id, { weight: "10" });
  });

  it("rejeita segunda recuperação na mesma turma", async () => {
    const { turma } = await seed();
    await makeAssessment(turma.id, { kind: "recuperacao" });
    await expect(makeAssessment(turma.id, { kind: "recuperacao" })).rejects.toThrow();
    await makeAssessment(turma.id);
    await makeAssessment(turma.id);
  });

  it("apagar a turma remove aulas, chamada, avaliações e notas", async () => {
    const { aluno, turma } = await seed();
    const aula = await makeLesson(turma.id);
    const av = await makeAssessment(turma.id);
    await db.insert(attendance).values({ lessonId: aula.id, studentId: aluno.id, status: "presente" });
    await db.insert(grades).values({ assessmentId: av.id, studentId: aluno.id, value: "8.00" });
    await db.delete(classes).where(eq(classes.id, turma.id));
    expect(await db.select().from(lessons)).toHaveLength(0);
    expect(await db.select().from(attendance)).toHaveLength(0);
    expect(await db.select().from(assessments)).toHaveLength(0);
    expect(await db.select().from(grades)).toHaveLength(0);
  });
});
