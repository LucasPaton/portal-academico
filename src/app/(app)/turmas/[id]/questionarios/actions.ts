"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { bracketed, formData, guard, num, type ActionResult } from "@/server/action";
import { DomainError } from "@/server/errors";
import { createQuiz, deleteQuiz, dueAtFromDate, publishQuizGrades, submitQuiz, type QuizInput } from "@/server/quizzes";

const isId = (v: string) => z.uuid().safeParse(v).success;
const bad = (error: string): ActionResult => ({ ok: false, error });
const invalid = (classId: string, quizId?: string) =>
  (!isId(classId) && bad("Turma inválida")) || (quizId !== undefined && !isId(quizId) && bad("Questionário inválido")) || null;
const path = (classId: string) => `/turmas/${classId}/questionarios`;

const quizForm = z.object({ title: z.string(), dueDate: z.string(), questions: z.string() });

export async function createQuizAction(classId: string, fd: FormData) {
  const e = invalid(classId);
  if (e) return e;
  return guard(path(classId), async (actor) => {
    const f = formData(quizForm, fd);
    const dueAt = dueAtFromDate(f.dueDate);
    if (!dueAt) throw new DomainError("Prazo inválido");
    let questions: QuizInput["questions"];
    try {
      questions = JSON.parse(f.questions); // conteúdo validado pelo serviço
    } catch {
      throw new DomainError("Questões inválidas");
    }
    await createQuiz(actor, classId, { title: f.title, dueAt, questions });
  });
}

export async function deleteQuizAction(classId: string, quizId: string) {
  const e = invalid(classId, quizId);
  if (e) return e;
  return guard(path(classId), async (actor) => {
    await deleteQuiz(actor, quizId);
  });
}

export async function submitQuizAction(classId: string, quizId: string, fd: FormData) {
  const e = invalid(classId, quizId);
  if (e) return e;
  return guard(`${path(classId)}/${quizId}`, async (actor) => {
    const answers = bracketed(fd, "answer").map(([questionId, v]) => {
      if (!isId(questionId)) throw new DomainError("Questão inválida");
      return { questionId, choice: Number(v) };
    });
    await submitQuiz(actor, quizId, answers);
  });
}

export async function publishQuizGradesAction(classId: string, quizId: string, fd: FormData) {
  const e = invalid(classId, quizId);
  if (e) return e;
  return guard(`${path(classId)}/${quizId}`, async (actor) => {
    const raw = fd.get("weight");
    const weight = raw === null ? undefined : formData(z.object({ weight: num("Peso inválido") }), new FormData(), { weight: String(raw).replace(",", ".") }).weight;
    await publishQuizGrades(actor, quizId, weight);
    revalidatePath(`/turmas/${classId}/notas`);
  });
}
