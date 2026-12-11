import { and, count, countDistinct, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { classes, enrollments, users } from "@/db/schema";
import { gradebook, reportCard } from "./grades";
import { brPct } from "@/lib/format";
import type { CurrentUser } from "./session";

export type Indicator = { label: string; value: string; caption?: string };

// ponytail: um gradebook por turma (N consultas); se as turmas crescerem, trocar por agregado SQL.
async function inRecovery(u: CurrentUser) {
  const mine = await db.select({ id: classes.id }).from(classes).where(eq(classes.professorId, u.id));
  let total = 0;
  for (const { id } of mine) {
    const { rows } = await gradebook(u, id);
    total += rows.filter(({ standing: s }) => s.status === "recuperacao" || s.status.startsWith("reprovado")).length;
  }
  return total;
}

/** Contagens do painel por papel (indicadores reais). */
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
      { label: "Alunos em recuperação", value: String(await inRecovery(u)) },
    ];
  }
  const card = await reportCard(u);
  const pcts = card.map((c) => c.standing.attendancePct).filter((p): p is number => p !== null);
  const rows = await db
    .select({ turmas: count(), disciplinas: countDistinct(classes.subjectId) })
    .from(classes)
    .innerJoin(enrollments, eq(enrollments.classId, classes.id))
    .where(eq(enrollments.studentId, u.id));
  return [
    { label: "Minhas turmas", value: String(rows[0].turmas) },
    { label: "Disciplinas", value: String(rows[0].disciplinas) },
    { label: "Frequência", value: pcts.length ? brPct(pcts.reduce((a, b) => a + b, 0) / pcts.length) : "—" },
  ];
}
