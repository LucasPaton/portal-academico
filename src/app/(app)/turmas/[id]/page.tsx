import { notFound } from "next/navigation";
import { z } from "zod";
import { ActionButton } from "@/components/action-button";
import { FormDialog } from "@/components/form-dialog";
import { SelectField } from "@/components/select-field";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { enrollStudentAction, unenrollStudentAction } from "@/app/(app)/admin/turmas/actions";
import { ClassTabs } from "@/components/class-tabs";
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
  const showEmail = user.role !== "aluno";
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">{detail.subject.name} - {detail.class.name}</h1>
        <p className="text-sm text-muted-foreground">{detail.course.name} · {detail.class.term} · Prof. {detail.professorName}</p>
      </div>
      {manages && <ClassTabs classId={id} active="alunos" />}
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
