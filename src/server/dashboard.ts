import { and, count, countDistinct, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { classes, enrollments, users } from "@/db/schema";
import type { CurrentUser } from "./session";

export type Indicator = { label: string; value: string; caption?: string };

/** Contagens do painel por papel (indicadores reais; frequência chega na Fase 2). */
export async function dashboardIndicators(u: CurrentUser): Promise<Indicator[]> {
  const n = async (q: Promise<{ n: number }[]>) => String((await q)[0].n);
  if (u.role === "admin") {
    const byRole = (r: "aluno" | "professor") =>
      n(db.select({ n: count() }).from(users).where(and(eq(users.role, r), isNull(users.archivedAt))));
    return [
      { label: "Alunos ativos", value: await byRole("aluno") },
      { label: "Turmas", value: await n(db.select({ n: count() }).from(classes)) },
      { label: "Professores", value: await byRole("professor") },
    ];
  }
  if (u.role === "professor") {
    const mine = eq(classes.professorId, u.id);
    return [
      { label: "Minhas turmas", value: await n(db.select({ n: count() }).from(classes).where(mine)) },
      {
        label: "Alunos nas minhas turmas",
        value: await n(
          db.select({ n: countDistinct(enrollments.studentId) }).from(enrollments)
            .innerJoin(classes, eq(classes.id, enrollments.classId)).where(mine),
        ),
      },
      { label: "Disciplinas", value: await n(db.select({ n: countDistinct(classes.subjectId) }).from(classes).where(mine)) },
    ];
  }
  const rows = await db
    .select({ turmas: count(), disciplinas: countDistinct(classes.subjectId) })
    .from(classes)
    .innerJoin(enrollments, eq(enrollments.classId, classes.id))
    .where(eq(enrollments.studentId, u.id));
  return [
    { label: "Minhas turmas", value: String(rows[0].turmas) },
    { label: "Disciplinas", value: String(rows[0].disciplinas) },
    { label: "Frequência", value: "—", caption: "disponível na Fase 2" },
  ];
}
