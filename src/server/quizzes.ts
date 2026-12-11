import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { enrollments, quizQuestions, quizSubmissions, quizzes, users } from "@/db/schema";
import { assertClassAccess, canAccessClass, canManageClass, ForbiddenError, requireRole } from "@/server/authz";
import { DomainError, isUniqueViolation } from "@/server/errors";
import { createAssessment, recordGrades } from "@/server/grades";
import { validDate } from "@/server/lessons";
import type { CurrentUser } from "@/server/session";

/** Prazo informado como data: vale até 23:59:59 de Brasília (UTC-3, sem horário de verão desde 2019). */
export function dueAtFromDate(s: string): Date | null {
  return validDate(s) ? new Date(`${s}T23:59:59-03:00`) : null;
}

const quizInput = z.object({
  title: z.string().trim().min(1, "Título deve ter entre 1 e 100 caracteres").max(100, "Título deve ter entre 1 e 100 caracteres"),
  dueAt: z.date("Prazo inválido").refine((d) => d.getTime() > Date.now(), "O prazo deve ser no futuro"),
  questions: z
    .array(
      z
        .object({
          prompt: z.string().trim().min(1, "Enunciado deve ter entre 1 e 1000 caracteres").max(1000, "Enunciado deve ter entre 1 e 1000 caracteres"),
          options: z
            .array(z.string().trim().min(1, "Alternativa deve ter entre 1 e 200 caracteres").max(200, "Alternativa deve ter entre 1 e 200 caracteres"))
            .min(2, "Cada questão precisa ter de 2 a 6 alternativas")
            .max(6, "Cada questão precisa ter de 2 a 6 alternativas"),
          correctIndex: z.int("Marque a alternativa correta de cada questão"),
        })
        .refine((q) => q.correctIndex >= 0 && q.correctIndex < q.options.length, "Marque a alternativa correta de cada questão"),
      "Questões inválidas",
    )
    .min(1, "O questionário precisa ter de 1 a 50 questões")
    .max(50, "O questionário precisa ter de 1 a 50 questões"),
});
export type QuizInput = z.input<typeof quizInput>;

const isClosed = (q: { dueAt: Date }) => q.dueAt.getTime() < Date.now();

async function assertManage(actor: CurrentUser, classId: string) {
  if (!(await canManageClass(actor, classId))) throw new ForbiddenError();
}

/** Questionário inexistente → Forbidden (não revela existência). */
async function findQuiz(quizId: string) {
  const [q] = await db.select().from(quizzes).where(eq(quizzes.id, quizId));
  if (!q) throw new ForbiddenError();
  return q;
}

async function manageQuiz(actor: CurrentUser, quizId: string) {
  const q = await findQuiz(quizId);
  await assertManage(actor, q.classId);
  return q;
}

/** Aluno matriculado na turma do questionário (só aluno). */
async function studentQuiz(actor: CurrentUser, quizId: string) {
  requireRole(actor, "aluno");
  const q = await findQuiz(quizId);
  if (!(await canAccessClass(actor, q.classId))) throw new ForbiddenError();
  return q;
}

const questionsOf = (quizId: string) =>
  db.select().from(quizQuestions).where(eq(quizQuestions.quizId, quizId)).orderBy(asc(quizQuestions.position));

export async function createQuiz(actor: CurrentUser, classId: string, input: QuizInput) {
  await assertManage(actor, classId);
  const r = quizInput.safeParse(input);
  if (!r.success) throw new DomainError(r.error.issues[0].message);
  const { title, dueAt, questions } = r.data;
  return db.transaction(async (tx) => {
    const [quiz] = await tx.insert(quizzes).values({ classId, title, dueAt }).returning();
    await tx.insert(quizQuestions).values(questions.map((q, position) => ({ quizId: quiz.id, position, ...q })));
    return quiz;
  });
}

export async function deleteQuiz(actor: CurrentUser, quizId: string) {
  await manageQuiz(actor, quizId);
  await db.delete(quizzes).where(eq(quizzes.id, quizId)); // questões e envios em cascata
}

/** Lista da turma. Gestor: contagem de envios. Aluno: se enviou e, só após o prazo, a nota. */
export async function listQuizzes(actor: CurrentUser, classId: string) {
  await assertClassAccess(actor, classId);
  const rows = await db
    .select({
      id: quizzes.id,
      title: quizzes.title,
      dueAt: quizzes.dueAt,
      questionCount: sql<number>`(select count(*)::int from ${quizQuestions} where "quiz_questions"."quiz_id" = "quizzes"."id")`,
      submissions: sql<number>`(select count(*)::int from ${quizSubmissions} where "quiz_submissions"."quiz_id" = "quizzes"."id")`,
    })
    .from(quizzes)
    .where(eq(quizzes.classId, classId))
    .orderBy(asc(quizzes.dueAt), asc(quizzes.title));
  if (actor.role !== "aluno") {
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(enrollments).where(eq(enrollments.classId, classId));
    return rows.map((r) => ({ ...r, closed: isClosed(r), enrolled: n }));
  }
  const mine = rows.length
    ? await db
        .select({ quizId: quizSubmissions.quizId, score: quizSubmissions.score })
        .from(quizSubmissions)
        .where(and(eq(quizSubmissions.studentId, actor.id), inArray(quizSubmissions.quizId, rows.map((r) => r.id))))
    : [];
  const byQuiz = new Map(mine.map((m) => [m.quizId, m.score]));
  return rows.map((r) => {
    const closed = isClosed(r);
    return {
      id: r.id, title: r.title, dueAt: r.dueAt, questionCount: r.questionCount, closed,
      submitted: byQuiz.has(r.id), score: closed ? (byQuiz.get(r.id) ?? null) : null,
    };
  });
}

/**
 * Visão do aluno. Antes do prazo: sem gabarito e sem nota (nem no objeto).
 * Depois do prazo: gabarito e, se respondeu, respostas e nota.
 */
export async function quizForStudent(actor: CurrentUser, quizId: string) {
  const quiz = await studentQuiz(actor, quizId);
  const qs = await questionsOf(quizId);
  const [sub] = await db
    .select({ answers: quizSubmissions.answers, score: quizSubmissions.score })
    .from(quizSubmissions)
    .where(and(eq(quizSubmissions.quizId, quizId), eq(quizSubmissions.studentId, actor.id)));
  const closed = isClosed(quiz);
  type Question = { id: string; prompt: string; options: string[]; correctIndex?: number };
  const header = { id: quiz.id, classId: quiz.classId, title: quiz.title, dueAt: quiz.dueAt, closed, submitted: !!sub };
  if (!closed) {
    const questions: Question[] = qs.map((q) => ({ id: q.id, prompt: q.prompt, options: q.options }));
    return { ...header, questions, result: null };
  }
  return {
    ...header,
    questions: qs.map((q): Question => ({ id: q.id, prompt: q.prompt, options: q.options, correctIndex: q.correctIndex })),
    result: sub ? { answers: sub.answers, score: sub.score, total: qs.length } : null,
  };
}

export async function submitQuiz(actor: CurrentUser, quizId: string, answers: { questionId: string; choice: number }[]) {
  const quiz = await studentQuiz(actor, quizId);
  if (isClosed(quiz)) throw new DomainError("Prazo encerrado");
  const qs = await questionsOf(quizId);
  const byId = new Map(answers.map((a) => [a.questionId, a.choice]));
  if (answers.length !== qs.length || byId.size !== qs.length || qs.some((q) => !byId.has(q.id)))
    throw new DomainError("Responda todas as questões");
  const chosen = qs.map((q) => {
    const c = byId.get(q.id);
    if (!Number.isInteger(c) || c! < 0 || c! >= q.options.length) throw new DomainError("Alternativa inválida");
    return c!;
  });
  const score = qs.filter((q, i) => q.correctIndex === chosen[i]).length;
  try {
    await db.insert(quizSubmissions).values({ quizId, studentId: actor.id, answers: chosen, score });
  } catch (e) {
    if (isUniqueViolation(e)) throw new DomainError("Você já respondeu este questionário");
    throw e;
  }
}

/** Resultados para o gestor: % de acerto e contagem por alternativa; nota de cada matriculado (null sem envio). */
export async function quizResults(actor: CurrentUser, quizId: string) {
  const quiz = await manageQuiz(actor, quizId);
  const [qs, subs, students] = await Promise.all([
    questionsOf(quizId),
    db.select().from(quizSubmissions).where(eq(quizSubmissions.quizId, quizId)),
    db
      .select({ id: users.id, name: users.name })
      .from(enrollments)
      .innerJoin(users, eq(users.id, enrollments.studentId))
      .where(eq(enrollments.classId, quiz.classId))
      .orderBy(users.name),
  ]);
  const scores = new Map(subs.map((s) => [s.studentId, s.score]));
  return {
    quiz: { ...quiz, closed: isClosed(quiz) },
    total: qs.length,
    submissions: subs.length,
    questions: qs.map((q, i) => {
      const counts = q.options.map(() => 0);
      for (const s of subs) counts[s.answers[i]]++;
      const correctPct = subs.length ? Math.round((counts[q.correctIndex] * 1000) / subs.length) / 10 : null;
      return { id: q.id, prompt: q.prompt, options: q.options, correctIndex: q.correctIndex, counts, correctPct };
    }),
    students: students.map((s) => ({ ...s, score: scores.get(s.id) ?? null })),
  };
}

/**
 * Lança a nota no boletim (após o prazo): na primeira vez cria uma avaliação regular com `weight`;
 * depois só atualiza as notas. Nota = acertos/total × 10; quem não respondeu fica sem nota.
 */
export async function publishQuizGrades(actor: CurrentUser, quizId: string, weight?: number) {
  const quiz = await manageQuiz(actor, quizId);
  if (!isClosed(quiz)) throw new DomainError("Só é possível lançar após o prazo");
  let assessmentId = quiz.assessmentId;
  if (!assessmentId) {
    const date = new Date(quiz.dueAt.getTime() - 3 * 3600_000).toISOString().slice(0, 10); // data de Brasília
    const a = await createAssessment(actor, quiz.classId, { name: quiz.title, weight: weight as number, kind: "regular", date });
    assessmentId = a.id;
    await db.update(quizzes).set({ assessmentId }).where(eq(quizzes.id, quizId));
  }
  const total = (await questionsOf(quizId)).length;
  // Só quem ainda está matriculado (recordGrades recusa os demais).
  const subs = await db
    .select({ studentId: quizSubmissions.studentId, score: quizSubmissions.score })
    .from(quizSubmissions)
    .innerJoin(enrollments, and(eq(enrollments.studentId, quizSubmissions.studentId), eq(enrollments.classId, quiz.classId)))
    .where(eq(quizSubmissions.quizId, quizId));
  await recordGrades(actor, assessmentId, subs.map((s) => ({ studentId: s.studentId, value: Math.round((s.score * 1000) / total) / 100 })));
}
