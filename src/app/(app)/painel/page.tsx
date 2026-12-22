import { StandingBadge } from "@/components/standing-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { dashboardCharts, dashboardIndicators, type Bar } from "@/server/dashboard";
import { requireUser } from "@/server/session";
import type { Status } from "@/server/standing";
import { BarCard } from "./charts";

/** Verde aprovado, âmbar recuperação, vermelho reprovado; o nome da situação fica no eixo. */
const STATUS_COLOR: Record<Status, string> = {
  aprovado: "var(--chart-2)",
  recuperacao: "var(--chart-4)",
  reprovado_nota: "var(--chart-3)",
  reprovado_falta: "var(--chart-3)",
  cursando: "var(--muted-foreground)",
};

const pick = (rows: Bar[], k: "media" | "frequencia") => rows.map((r) => ({ name: r.name, value: r[k] }));

async function Charts({ user }: { user: Awaited<ReturnType<typeof requireUser>> }) {
  const d = await dashboardCharts(user);
  if (d.role === "admin")
    return (
      <>
        <BarCard title="Alunos por curso" fmt="int" data={d.studentsPerCourse.map((c) => ({ name: c.name, value: c.alunos }))} />
        <BarCard
          title="Situação das matrículas"
          fmt="int"
          data={d.statusDistribution.map((s) => ({ name: s.label, value: s.total, color: STATUS_COLOR[s.status] }))}
        />
      </>
    );
  if (d.role === "aluno")
    return (
      <>
        <BarCard title="Média por disciplina" fmt="nota" data={pick(d.subjects, "media")} />
        <BarCard title="Frequência por disciplina" fmt="pct" data={pick(d.subjects, "frequencia")} />
      </>
    );
  return (
    <>
      <BarCard title="Média por turma" fmt="nota" data={pick(d.classes, "media")} />
      <BarCard title="Frequência por turma" fmt="pct" data={pick(d.classes, "frequencia")} />
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle className="text-base">Alunos em risco</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Aluno</TableHead>
                <TableHead>Turma</TableHead>
                <TableHead>Situação</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {d.atRisk.map((r, i) => (
                <TableRow key={i}>
                  <TableCell>{r.student}</TableCell>
                  <TableCell>{r.className}</TableCell>
                  <TableCell><StandingBadge status={r.status} /></TableCell>
                </TableRow>
              ))}
              {!d.atRisk.length && (
                <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground">Nenhum aluno em risco.</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}

export default async function PainelPage() {
  const user = await requireUser();
  const indicadores = await dashboardIndicators(user);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Olá, {user.name}</h1>
      <div className="grid gap-4 sm:grid-cols-3">
        {indicadores.map((i) => (
          <Card key={i.label} className={i.alert ? "ring-2 ring-primary/70" : undefined}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                {i.alert && <span aria-hidden className="size-2 rounded-full bg-primary" />}
                {i.label}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-semibold tabular-nums text-foreground">{i.value}</div>
              {i.caption && <p className="mt-1 text-xs text-muted-foreground">{i.caption}</p>}
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Charts user={user} />
      </div>
    </div>
  );
}
