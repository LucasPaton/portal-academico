import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db";
import { grades, quizSubmissions, quizzes } from "@/db/schema";
import { resetDb } from "@/db/test-utils";
import { enroll, makeClass, makeCourse, makeSubject, makeUser } from "@/db/test-factories";
import { ForbiddenError } from "@/server/authz";
import { gradebook } from "@/server/grades";
import {
  createQuiz, deleteQuiz, dueAtFromDate, listQuizzes, publishQuizGrades, quizForStudent, quizResults, submitQuiz,
} from "@/server/quizzes";

beforeEach(resetDb);

const tomorrow = () => new Date(Date.now() + 86400000);
const questions = [
  { prompt: "2 + 2?", options: ["3", "4", "5"], correctIndex: 1 },
  { prompt: "Capital do Brasil?", options: ["Brasília", "Rio"], correctIndex: 0 },
];

async function setup() {
  const admin = await makeUser("admin");
  const prof = await makeUser("professor");
  const other = await makeUser("professor");
  const a1 = await makeUser("aluno", { name: "Bruno" });
  const a2 = await makeUser("aluno", { name: "Ana" });
  const outsider = await makeUser("aluno");
  const subject = await makeSubject((await makeCourse()).id);
  const cls = await makeClass({ subjectId: subject.id, professorId: prof.id });
  await enroll(cls.id, a1.id);
  await enroll(cls.id, a2.id);
  const quiz = await createQuiz(prof, cls.id, { title: "  Revisão ", dueAt: tomorrow(), questions });
  return { admin, prof, other, a1, a2, outsider, cls, quiz };
}

/** Respostas por id de questão, na ordem de `questions`. */
async function answers(actor: Parameters<typeof quizForStudent>[0], quizId: string, choices: number[]) {
  const q = await quizForStudent(actor, quizId);
  return q.questions.map((x, i) => ({ questionId: x.id, choice: choices[i] }));
}

const close = (quizId: string) => db.update(quizzes).set({ dueAt: new Date(Date.now() - 1000) }).where(eq(quizzes.id, quizId));

describe("dueAtFromDate", () => {
  it("prazo vai até 23:59:59 de Brasília do dia; data inválida → null", () => {
    expect(dueAtFromDate("2027-06-01")?.toISOString()).toBe("2027-06-02T02:59:59.000Z");
    expect(dueAtFromDate("2027-02-30")).toBeNull();
    expect(dueAtFromDate("abc")).toBeNull();
  });
});

describe("criação", () => {
  it("normaliza título e guarda questões na ordem", async () => {
    const { prof, a1, cls, quiz } = await setup();
    expect(quiz.title).toBe("Revisão");
    const r = await quizResults(prof, quiz.id);
    expect(r.questions.map((q) => q.prompt)).toEqual(["2 + 2?", "Capital do Brasil?"]);
    expect(r.questions[0].correctIndex).toBe(1);
    expect((await listQuizzes(prof, cls.id))[0]).toMatchObject({ title: "Revisão", questionCount: 2, submissions: 0, enrolled: 2 });
    await submitQuiz(a1, quiz.id, await answers(a1, quiz.id, [0, 0]));
    expect((await listQuizzes(prof, cls.id))[0]).toMatchObject({ submissions: 1 });
  });

  it("valida conteúdo", async () => {
    const { prof, cls } = await setup();
    const bad = (i: object) => createQuiz(prof, cls.id, { title: "Q", dueAt: tomorrow(), questions, ...i });
    await expect(bad({ title: " " })).rejects.toThrow("Título deve ter entre 1 e 100 caracteres");
    await expect(bad({ dueAt: new Date(Date.now() - 1000) })).rejects.toThrow("O prazo deve ser no futuro");
    await expect(bad({ questions: [] })).rejects.toThrow("O questionário precisa ter de 1 a 50 questões");
    await expect(bad({ questions: [{ prompt: "?", options: ["a"], correctIndex: 0 }] })).rejects.toThrow(
      "Cada questão precisa ter de 2 a 6 alternativas",
    );
    await expect(bad({ questions: [{ prompt: "?", options: ["a", " "], correctIndex: 0 }] })).rejects.toThrow(
      "Alternativa deve ter entre 1 e 200 caracteres",
    );
    await expect(bad({ questions: [{ prompt: " ", options: ["a", "b"], correctIndex: 0 }] })).rejects.toThrow(
      "Enunciado deve ter entre 1 e 1000 caracteres",
    );
    await expect(bad({ questions: [{ prompt: "?", options: ["a", "b"], correctIndex: 2 }] })).rejects.toThrow(
      "Marque a alternativa correta de cada questão",
    );
  });

  it("outro professor e aluno não criam; outro professor não apaga", async () => {
    const { other, a1, cls, quiz, prof } = await setup();
    await expect(createQuiz(other, cls.id, { title: "Q", dueAt: tomorrow(), questions })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(createQuiz(a1, cls.id, { title: "Q", dueAt: tomorrow(), questions })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(deleteQuiz(other, quiz.id)).rejects.toBeInstanceOf(ForbiddenError);
    await deleteQuiz(prof, quiz.id);
    expect(await listQuizzes(prof, cls.id)).toHaveLength(0);
  });
});

describe("resposta do aluno", () => {
  it("antes do prazo o aluno não recebe gabarito nem nota", async () => {
    const { a1, quiz } = await setup();
    const before = await quizForStudent(a1, quiz.id);
    expect(before.closed).toBe(false);
    expect(before.submitted).toBe(false);
    for (const q of before.questions) expect(q).not.toHaveProperty("correctIndex");
    await submitQuiz(a1, quiz.id, await answers(a1, quiz.id, [1, 1]));
    const after = await quizForStudent(a1, quiz.id);
    expect(after.submitted).toBe(true);
    expect(after.result).toBeNull();
    expect(JSON.stringify(after)).not.toContain("correctIndex");
    expect((await listQuizzes(a1, quiz.classId))[0]).toMatchObject({ submitted: true, score: null });
  });

  it("depois do prazo mostra nota, respostas e gabarito", async () => {
    const { a1, quiz } = await setup();
    await submitQuiz(a1, quiz.id, await answers(a1, quiz.id, [1, 1]));
    await close(quiz.id);
    const q = await quizForStudent(a1, quiz.id);
    expect(q.closed).toBe(true);
    expect(q.result).toEqual({ answers: [1, 1], score: 1, total: 2 });
    expect(q.questions.map((x) => x.correctIndex)).toEqual([1, 0]);
    expect((await listQuizzes(a1, quiz.classId))[0]).toMatchObject({ submitted: true, score: 1 });
  });

  it("uma tentativa só; prazo vencido recusado", async () => {
    const { a1, a2, quiz } = await setup();
    const ans = await answers(a1, quiz.id, [1, 0]);
    await submitQuiz(a1, quiz.id, ans);
    await expect(submitQuiz(a1, quiz.id, ans)).rejects.toThrow("Você já respondeu este questionário");
    await close(quiz.id);
    await expect(submitQuiz(a2, quiz.id, ans)).rejects.toThrow("Prazo encerrado");
    expect(await db.select().from(quizSubmissions)).toHaveLength(1);
  });

  it("exige todas as questões, alternativas válidas e sem repetição", async () => {
    const { a1, quiz } = await setup();
    const [q1, q2] = await answers(a1, quiz.id, [0, 0]);
    const err = "Responda todas as questões";
    await expect(submitQuiz(a1, quiz.id, [q1])).rejects.toThrow(err);
    await expect(submitQuiz(a1, quiz.id, [q1, q1])).rejects.toThrow(err);
    await expect(submitQuiz(a1, quiz.id, [q1, { ...q2, choice: 2 }])).rejects.toThrow("Alternativa inválida");
    await expect(submitQuiz(a1, quiz.id, [q1, { ...q2, choice: 0.5 }])).rejects.toThrow("Alternativa inválida");
    await expect(submitQuiz(a1, quiz.id, [q1, { questionId: crypto.randomUUID(), choice: 0 }])).rejects.toThrow(err);
    expect(await db.select().from(quizSubmissions)).toHaveLength(0);
  });

  it("aluno de fora, professor e admin não respondem; aluno de fora não vê", async () => {
    const { a1, outsider, prof, admin, quiz } = await setup();
    const ans = await answers(a1, quiz.id, [1, 0]);
    await expect(quizForStudent(outsider, quiz.id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(listQuizzes(outsider, quiz.classId)).rejects.toBeInstanceOf(ForbiddenError);
    for (const u of [outsider, prof, admin]) await expect(submitQuiz(u, quiz.id, ans)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(quizForStudent(a1, crypto.randomUUID())).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("resultados", () => {
  it("% de acerto por questão, contagem por alternativa e nota por aluno", async () => {
    const { prof, a1, a2, quiz, other } = await setup();
    await submitQuiz(a1, quiz.id, await answers(a1, quiz.id, [1, 0]));
    await submitQuiz(a2, quiz.id, await answers(a2, quiz.id, [2, 0]));
    const r = await quizResults(prof, quiz.id);
    expect(r.questions.map((q) => q.correctPct)).toEqual([50, 100]);
    expect(r.questions[0].counts).toEqual([0, 1, 1]);
    expect(r.students).toEqual([
      { id: a2.id, name: "Ana", score: 1 },
      { id: a1.id, name: "Bruno", score: 2 },
    ]);
    expect(r.total).toBe(2);
    await expect(quizResults(other, quiz.id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(quizResults(a1, quiz.id)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("sem envios → % nulo; aluno sem envio aparece sem nota", async () => {
    const { prof, quiz } = await setup();
    const r = await quizResults(prof, quiz.id);
    expect(r.questions.map((q) => q.correctPct)).toEqual([null, null]);
    expect(r.students.map((s) => s.score)).toEqual([null, null]);
  });
});

describe("lançar no boletim", () => {
  it("só após o prazo; cria avaliação e grava acertos/total × 10; repetir atualiza", async () => {
    const { prof, a1, a2, cls, quiz, other } = await setup();
    await submitQuiz(a1, quiz.id, await answers(a1, quiz.id, [1, 1]));
    await expect(publishQuizGrades(prof, quiz.id, 2)).rejects.toThrow("Só é possível lançar após o prazo");
    await close(quiz.id);
    await expect(publishQuizGrades(other, quiz.id, 2)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(publishQuizGrades(prof, quiz.id)).rejects.toThrow("Peso deve estar entre 0,01 e 10");
    await publishQuizGrades(prof, quiz.id, 2);
    let gb = await gradebook(prof, cls.id);
    expect(gb.assessments).toEqual([expect.objectContaining({ name: "Revisão", kind: "regular", weight: 2 })]);
    const aid = gb.assessments[0].id;
    expect(gb.rows.find((r) => r.student.id === a1.id)?.grades[aid]).toBe(5);
    expect(gb.rows.find((r) => r.student.id === a2.id)?.grades[aid]).toBeNull();
    await db.update(quizSubmissions).set({ score: 2 });
    await publishQuizGrades(prof, quiz.id); // já vinculado: só atualiza as notas
    gb = await gradebook(prof, cls.id);
    expect(gb.assessments).toHaveLength(1);
    expect(gb.rows.find((r) => r.student.id === a1.id)?.grades[aid]).toBe(10);
    expect(await db.select().from(grades)).toHaveLength(1);
  });
});
