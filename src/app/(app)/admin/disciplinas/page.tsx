import { FormDialog } from "@/components/form-dialog";
import { SearchBox } from "@/components/search-box";
import { SelectField } from "@/components/select-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireAdminPage } from "@/server/action";
import { listCourses, listSubjects } from "@/server/catalog";
import { createSubjectAction } from "./actions";

export default async function DisciplinasPage(props: PageProps<"/admin/disciplinas">) {
  const actor = await requireAdminPage();
  const { q } = await props.searchParams;
  const search = typeof q === "string" ? q : undefined;
  const [subjects, courses] = await Promise.all([listSubjects(actor, search), listCourses(actor)]);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Disciplinas</h1>
      <div className="flex items-center justify-between gap-2">
        <SearchBox q={search} placeholder="Buscar disciplina" />
        <FormDialog title="Nova disciplina" trigger="Nova disciplina" action={createSubjectAction} submitLabel="Criar">
          <SelectField name="courseId" label="Curso" options={courses.map((c) => ({ value: c.id, label: c.name }))} />
          <div className="grid gap-1.5"><Label htmlFor="n">Nome</Label><Input id="n" name="name" required /></div>
          <div className="grid gap-1.5"><Label htmlFor="h">Carga horária (horas)</Label><Input id="h" name="workloadHours" type="number" min="1" max="2000" step="1" required /></div>
        </FormDialog>
      </div>
      <Table>
        <TableHeader><TableRow><TableHead>Disciplina</TableHead><TableHead>Curso</TableHead><TableHead>Carga horária</TableHead></TableRow></TableHeader>
        <TableBody>
          {subjects.map((s) => (
            <TableRow key={s.id}><TableCell>{s.name}</TableCell><TableCell>{s.courseName}</TableCell><TableCell>{s.workloadHours} h</TableCell></TableRow>
          ))}
          {!subjects.length && <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground">Nenhuma disciplina encontrada</TableCell></TableRow>}
        </TableBody>
      </Table>
    </div>
  );
}
