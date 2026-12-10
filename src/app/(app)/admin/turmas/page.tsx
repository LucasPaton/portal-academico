import Link from "next/link";
import { FormDialog } from "@/components/form-dialog";
import { SelectField } from "@/components/select-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireAdminPage } from "@/server/action";
import { listMyClasses, listPeople, listSubjects } from "@/server/catalog";
import { createClassAction } from "./actions";

export default async function TurmasAdminPage() {
  const actor = await requireAdminPage();
  const [classes, subjects, professors] = await Promise.all([listMyClasses(actor), listSubjects(actor), listPeople(actor, "professor")]);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Turmas</h1>
      <div className="flex justify-end">
        <FormDialog title="Nova turma" trigger="Nova turma" action={createClassAction} submitLabel="Criar">
          <SelectField name="subjectId" label="Disciplina" options={subjects.map((s) => ({ value: s.id, label: `${s.name} (${s.courseName})` }))} />
          <SelectField name="professorId" label="Professor" options={professors.map((p) => ({ value: p.id, label: p.name }))} />
          <div className="grid gap-1.5"><Label htmlFor="t">Período</Label><Input id="t" name="term" placeholder="2026.1" required /></div>
          <div className="grid gap-1.5"><Label htmlFor="n">Nome da turma</Label><Input id="n" name="name" placeholder="A" required /></div>
        </FormDialog>
      </div>
      <Table>
        <TableHeader><TableRow><TableHead>Turma</TableHead><TableHead>Disciplina</TableHead><TableHead>Curso</TableHead><TableHead>Período</TableHead><TableHead>Professor</TableHead></TableRow></TableHeader>
        <TableBody>
          {classes.map((c) => (
            <TableRow key={c.id}>
              <TableCell><Link href={`/turmas/${c.id}`} className="font-medium underline-offset-4 hover:underline">{c.name}</Link></TableCell>
              <TableCell>{c.subjectName}</TableCell><TableCell>{c.courseName}</TableCell><TableCell>{c.term}</TableCell><TableCell>{c.professorName}</TableCell>
            </TableRow>
          ))}
          {!classes.length && <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground">Nenhuma turma cadastrada</TableCell></TableRow>}
        </TableBody>
      </Table>
    </div>
  );
}
