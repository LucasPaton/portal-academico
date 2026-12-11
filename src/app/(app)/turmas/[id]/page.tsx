import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ActionButton } from "@/components/action-button";
import { FormDialog } from "@/components/form-dialog";
import { SelectField } from "@/components/select-field";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { enrollStudentAction, unenrollStudentAction } from "@/app/(app)/admin/turmas/actions";
import { ClassTabs } from "@/components/class-tabs";
import { StandingBadge } from "@/components/standing-badge";
import { brNum, brPct } from "@/lib/format";
import { attendanceSummary } from "@/server/lessons";
import { studentStanding } from "@/server/grades";
import { canManageClass, ForbiddenError } from "@/server/authz";
import { getClassDetail, listPeople } from "@/server/catalog";
import { requireUser } from "@/server/session";

export default async function TurmaDetalhePage(props: PageProps<"/turmas/[id]">) {
  const user = await requireUser();
  const { id } = await props.params;
  if (!z.uuid().safeParse(id).success) notFound();
  const detail = await getClassDetail(user, id).catch((e) => {
    if (e instanceof ForbiddenError) notFound();
    throw e;
  });
  const isAdmin = user.role === "admin";
  const enrolled = new Set(detail.students.map((s) => s.id));
  const candidates = isAdmin ? (await listPeople(user, "aluno")).filter((a) => !enrolled.has(a.id)) : [];
  const manages = await canManageClass(user, id);
  const mine = user.role === "aluno"
    ? await Promise.all([studentStanding(user, id, user.id), attendanceSummary(user, id, user.id)])
    : null;
  const showEmail = user.role !== "aluno";
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">{detail.subject.name} - {detail.class.name}</h1>
        <p className="text-sm text-muted-foreground">{detail.course.name} · {detail.class.term} · Prof. {detail.professorName}</p>
      </div>
      {manages && <ClassTabs classId={id} active="alunos" />}
      {user.role === "aluno" && (
        <Link href={`/turmas/${id}/questionarios`} className={buttonVariants({ variant: "outline" })}>Questionários</Link>
      )}
      {mine && (
        <section className="space-y-3 rounded-lg border p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-medium">Meu desempenho</h2>
            <StandingBadge status={mine[0].standing.status} />
          </div>
          <dl className="grid gap-4 text-sm sm:grid-cols-3">
            <div><dt className="text-muted-foreground">Média</dt><dd className="text-xl font-semibold">{brNum(mine[0].standing.average)}</dd></div>
            {mine[0].standing.finalGrade !== null && (
              <div><dt className="text-muted-foreground">Recuperação/Final</dt><dd className="text-xl font-semibold">{brNum(mine[0].standing.finalGrade)}</dd></div>
            )}
            <div>
              <dt className="text-muted-foreground">Frequência</dt>
              <dd className="text-xl font-semibold">{mine[0].standing.attendancePct === null ? "—" : brPct(mine[0].standing.attendancePct)}</dd>
              <dd className="text-muted-foreground">{mine[1].given} aulas · {mine[1].absences} faltas · {mine[1].justified} justificadas</dd>
            </div>
          </dl>
          <Table>
            <TableHeader><TableRow><TableHead>Avaliação</TableHead><TableHead>Peso</TableHead><TableHead>Nota</TableHead></TableRow></TableHeader>
            <TableBody>
              {mine[0].grades.map((g) => (
                <TableRow key={g.assessmentId}>
                  <TableCell>{g.name}</TableCell>
                  <TableCell>{g.kind === "recuperacao" ? "Recuperação" : brNum(Number(g.weight))}</TableCell>
                  <TableCell>{brNum(g.value)}</TableCell>
                </TableRow>
              ))}
              {!mine[0].grades.length && <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground">Nenhuma avaliação lançada</TableCell></TableRow>}
            </TableBody>
          </Table>
        </section>
      )}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-medium">Alunos matriculados ({detail.students.length})</h2>
        {isAdmin && (
          <FormDialog title="Matricular aluno" trigger="Matricular aluno" action={enrollStudentAction} submitLabel="Matricular">
            <input type="hidden" name="classId" value={id} />
            <SelectField name="studentId" label="Aluno" options={candidates.map((a) => ({ value: a.id, label: a.name }))} />
          </FormDialog>
        )}
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Nome</TableHead>
            {showEmail && <TableHead>E-mail</TableHead>}
            {isAdmin && <TableHead className="w-28"><span className="sr-only">Ações</span></TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {detail.students.map((s) => (
            <TableRow key={s.id}>
              <TableCell>{s.name}</TableCell>
              {showEmail && <TableCell>{s.email}</TableCell>}
              {isAdmin && <TableCell><ActionButton action={unenrollStudentAction.bind(null, id, s.id)}>Desmatricular</ActionButton></TableCell>}
            </TableRow>
          ))}
          {!detail.students.length && <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground">Nenhum aluno matriculado</TableCell></TableRow>}
        </TableBody>
      </Table>
    </div>
  );
}
