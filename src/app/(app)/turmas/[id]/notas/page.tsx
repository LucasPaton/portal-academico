import { notFound } from "next/navigation";
import { z } from "zod";
import { ActionButton } from "@/components/action-button";
import { ClassTabs } from "@/components/class-tabs";
import { FormDialog } from "@/components/form-dialog";
import { SelectField } from "@/components/select-field";
import { StandingBadge } from "@/components/standing-badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { brNumber } from "@/lib/format";
import { canManageClass } from "@/server/authz";
import { getClassDetail } from "@/server/catalog";
import { gradebook } from "@/server/grades";
import { requireUser } from "@/server/session";
import { createAssessmentAction, deleteAssessmentAction, saveGradesAction } from "../actions";
import { GradeColumnForm } from "../grade-column-form";

export default async function NotasPage(props: PageProps<"/turmas/[id]/notas">) {
  const user = await requireUser();
  const { id } = await props.params;
  if (!z.uuid().safeParse(id).success) notFound();
  if (!(await canManageClass(user, id))) notFound();
  const [detail, book] = await Promise.all([getClassDetail(user, id), gradebook(user, id)]);
  const colSpan = book.assessments.length + 4;
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">{detail.subject.name} - {detail.class.name}</h1>
        <p className="text-sm text-muted-foreground">{detail.course.name} · {detail.class.term}</p>
      </div>
      <ClassTabs classId={id} active="notas" />
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-medium">Notas ({book.assessments.length} avaliações)</h2>
        <FormDialog title="Nova avaliação" trigger="Nova avaliação" action={createAssessmentAction.bind(null, id)} submitLabel="Criar avaliação">
          <div className="grid gap-1.5">
            <Label htmlFor="as-name">Nome</Label>
            <Input id="as-name" name="name" required maxLength={100} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="as-weight">Peso</Label>
            <Input id="as-weight" name="weight" type="text" inputMode="decimal" defaultValue="1" required />
          </div>
          <SelectField name="kind" label="Tipo" defaultValue="regular"
            options={[{ value: "regular", label: "Regular" }, { value: "recuperacao", label: "Recuperação" }]} />
        </FormDialog>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Aluno</TableHead>
            {book.assessments.map((a) => (
              <TableHead key={a.id} className="min-w-32 align-top">
                <div className="flex items-start justify-between gap-1">
                  <span>{a.name}<span className="block text-xs font-normal text-muted-foreground">
                    {a.kind === "recuperacao" ? "Recuperação" : `Peso ${brNumber.format(Number(a.weight))}`}</span></span>
                  <ActionButton action={deleteAssessmentAction.bind(null, id, a.id)}
                    confirm="Excluir avaliação? As notas lançadas nela também serão apagadas.">Excluir</ActionButton>
                </div>
                <GradeColumnForm id={`grades-${a.id}`} label={`Salvar notas de ${a.name}`} action={saveGradesAction.bind(null, id, a.id)} />
              </TableHead>
            ))}
            <TableHead>Média</TableHead>
            <TableHead>Freq.</TableHead>
            <TableHead>Situação</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {book.rows.map((r) => (
            <TableRow key={r.student.id}>
              <TableCell>{r.student.name}</TableCell>
              {book.assessments.map((a) => {
                const v = r.grades[a.id];
                return (
                  <TableCell key={a.id}>
                    <Input form={`grades-${a.id}`} name={`grade[${r.student.id}]`} type="text" inputMode="decimal"
                      aria-label={`${a.name} - ${r.student.name}`} className="w-20"
                      defaultValue={v === null ? "" : brNumber.format(v)} />
                  </TableCell>
                );
              })}
              <TableCell>{r.standing.average === null ? "—" : brNumber.format(r.standing.average)}</TableCell>
              <TableCell>{r.standing.attendancePct === null ? "—" : `${r.standing.attendancePct.toFixed(1).replace(".", ",")}%`}</TableCell>
              <TableCell><StandingBadge status={r.standing.status} /></TableCell>
            </TableRow>
          ))}
          {!book.rows.length && <TableRow><TableCell colSpan={colSpan} className="text-center text-muted-foreground">Nenhum aluno matriculado</TableCell></TableRow>}
        </TableBody>
      </Table>
    </div>
  );
}
