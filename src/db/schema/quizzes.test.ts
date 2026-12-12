import { eq } from "drizzle-orm";
import { db } from "@/db";
import { classes, quizQuestions, quizSubmissions, quizzes } from "@/db/schema";
import { resetDb } from "@/db/test-utils";
import { enroll, makeClass, makeCourse, makeSubject, makeUser } from "@/db/test-factories";

async function seed() {
  const prof = await makeUser("professor");
  const aluno = await makeUser("aluno");
  const subject = await makeSubject((await makeCourse()).id);
  const turma = await makeClass({ subjectId: subject.id, professorId: prof.id });
  await enroll(turma.id, aluno.id);
  const [quiz] = await db.insert(quizzes).values({ classId: turma.id, title: "Q", dueAt: new Date(Date.now() + 86400000) }).returning();
  return { aluno, turma, quiz };
}

describe("esquema de questionários", () => {
  beforeEach(resetDb);

  it("rejeita índice correto fora das alternativas", async () => {
    const { quiz } = await seed();
    const q = (correctIndex: number, position: number) =>
      db.insert(quizQuestions).values({ quizId: quiz.id, position, prompt: "?", options: ["a", "b"], correctIndex });
    await expect(q(2, 0)).rejects.toThrow();
    await expect(q(-1, 0)).rejects.toThrow();
    await q(1, 0);
  });

  it("uma tentativa por aluno", async () => {
    const { aluno, quiz } = await seed();
    await db.insert(quizSubmissions).values({ quizId: quiz.id, studentId: aluno.id, answers: [0], score: 1 });
    await expect(
      db.insert(quizSubmissions).values({ quizId: quiz.id, studentId: aluno.id, answers: [1], score: 0 }),
    ).rejects.toThrow();
  });

  it("apagar a turma remove questionários, questões e envios", async () => {
    const { aluno, turma, quiz } = await seed();
    await db.insert(quizQuestions).values({ quizId: quiz.id, position: 0, prompt: "?", options: ["a", "b"], correctIndex: 0 });
    await db.insert(quizSubmissions).values({ quizId: quiz.id, studentId: aluno.id, answers: [0], score: 1 });
    await db.delete(classes).where(eq(classes.id, turma.id));
    expect(await db.select().from(quizzes)).toHaveLength(0);
    expect(await db.select().from(quizQuestions)).toHaveLength(0);
    expect(await db.select().from(quizSubmissions)).toHaveLength(0);
  });
});
