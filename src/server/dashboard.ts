import { and, count, countDistinct, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { classes, enrollments, users } from "@/db/schema";
import { classStandings, reportCard } from "./grades";
import { brPct } from "@/lib/format";
import type { CurrentUser } from "./session";
import { statusLabel, type Status } from "./standing";

/** `alert` marca o único indicador que pede atenção (destaque âmbar no painel). */
export type Indicator = { label: string; value: string; caption?: string; alert?: boolean };

const atRisk = (s: Status) => s === "recuperacao" || s.startsWith("reprovado");

/** Matrículas das turmas do professor, com a situação de cada aluno. */
async function professorStandings(u: CurrentUser) {
  const mine = await db.select({ id: classes.id }).from(classes).where(eq(classes.professorId, u.id));
  return classStandings(mine.map((c) => c.id));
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
    const emRisco = (await professorStandings(u)).filter((r) => atRisk(r.standing.status)).length;
    return [
      { label: "Minhas turmas", value: await n(db.select({ n: count() }).from(classes).where(mine)) },
      {
        label: "Alunos nas minhas turmas",
        value: await n(
          db.select({ n: countDistinct(enrollments.studentId) }).from(enrollments)
            .innerJoin(classes, eq(classes.id, enrollments.classId)).where(mine),
        ),
      },
      { label: "Alunos em risco", value: String(emRisco), alert: emRisco > 0 },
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

/** Média simples dos valores presentes, com `digits` casas; null se não houver nenhum. */
function mean(xs: (number | null)[], digits: number) {
  const v = xs.filter((x): x is number => x !== null);
  if (!v.length) return null;
  const f = 10 ** digits;
  return Math.round((v.reduce((a, b) => a + b, 0) / v.length) * f) / f;
}

export type Bar = { name: string; media: number | null; frequencia: number | null };
export type DashboardCharts =
  | {
      role: "admin";
      studentsPerCourse: { name: string; alunos: number }[];
      statusDistribution: { status: Status; label: string; total: number }[];
    }
  | { role: "professor"; classes: Bar[]; atRisk: { student: string; className: string; status: Status }[] }
  | { role: "aluno"; subjects: Bar[] };

const STATUS_ORDER: Status[] = ["aprovado", "recuperacao", "reprovado_nota", "reprovado_falta", "cursando"];
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

/** Dados dos gráficos do painel, por papel. */
export async function dashboardCharts(u: CurrentUser): Promise<DashboardCharts> {
  if (u.role === "admin") {
    // nota: calcula a situação de todas as matrículas em memória; trocar por agregado SQL se a base crescer muito.
    const all = await db.select({ id: classes.id }).from(classes);
    const rows = await classStandings(all.map((c) => c.id));
    const perCourse = new Map<string, { name: string; ids: Set<string> }>();
    for (const r of rows) {
      const c = perCourse.get(r.courseId) ?? { name: r.courseName, ids: new Set<string>() };
      c.ids.add(r.student.id);
      perCourse.set(r.courseId, c);
    }
    return {
      role: "admin",
      studentsPerCourse: [...perCourse.values()].map((c) => ({ name: c.name, alunos: c.ids.size })).sort(byName),
      statusDistribution: STATUS_ORDER.map((status) => ({
        status,
        label: statusLabel(status),
        total: rows.filter((r) => r.standing.status === status).length,
      })),
    };
  }
  if (u.role === "professor") {
    const rows = await professorStandings(u);
    const label = (r: (typeof rows)[number]) => `${r.subjectName} · ${r.className}`;
    const perClass = new Map<string, typeof rows>();
    for (const r of rows) perClass.set(r.classId, [...(perClass.get(r.classId) ?? []), r]);
    return {
      role: "professor",
      classes: [...perClass.values()]
        .map((rs) => ({
          name: label(rs[0]),
          media: mean(rs.map((r) => r.standing.average), 2),
          frequencia: mean(rs.map((r) => r.standing.attendancePct), 1),
        }))
        .sort(byName),
      atRisk: rows
        .filter((r) => atRisk(r.standing.status))
        .map((r) => ({ student: r.student.name, className: label(r), status: r.standing.status })),
    };
  }
  const card = await reportCard(u);
  return {
    role: "aluno",
    subjects: card.map((c) => ({ name: c.subjectName, media: c.standing.average, frequencia: c.standing.attendancePct })),
  };
}
