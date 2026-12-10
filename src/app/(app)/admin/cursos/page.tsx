import { FormDialog } from "@/components/form-dialog";
import { SearchBox } from "@/components/search-box";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireAdminPage } from "@/server/action";
import { listCourses } from "@/server/catalog";
import { createCourseAction, updateCourseAction } from "./actions";

type C = { id?: string; name?: string; minAverage?: string; minRecoveryGrade?: string; minAttendancePct?: number };

function CourseFields({ c = {} }: { c?: C }) {
  const k = c.id ?? "new";
  return (
    <>
      {c.id && <input type="hidden" name="id" value={c.id} />}
      <div className="grid gap-1.5"><Label htmlFor={`n-${k}`}>Nome</Label><Input id={`n-${k}`} name="name" defaultValue={c.name} required /></div>
      <div className="grid gap-1.5"><Label htmlFor={`a-${k}`}>Média mínima (0 a 10)</Label><Input id={`a-${k}`} name="minAverage" type="number" step="0.01" min="0" max="10" defaultValue={c.minAverage ?? "7.00"} required /></div>
      <div className="grid gap-1.5"><Label htmlFor={`r-${k}`}>Nota mínima de recuperação (0 a 10)</Label><Input id={`r-${k}`} name="minRecoveryGrade" type="number" step="0.01" min="0" max="10" defaultValue={c.minRecoveryGrade ?? "5.00"} required /></div>
      <div className="grid gap-1.5"><Label htmlFor={`f-${k}`}>Frequência mínima % (0 a 100)</Label><Input id={`f-${k}`} name="minAttendancePct" type="number" step="1" min="0" max="100" defaultValue={c.minAttendancePct ?? 75} required /></div>
    </>
  );
}

export default async function CursosPage(props: PageProps<"/admin/cursos">) {
  const actor = await requireAdminPage();
  const { q } = await props.searchParams;
  const search = typeof q === "string" ? q : undefined;
  const courses = await listCourses(actor, search);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Cursos</h1>
      <div className="flex items-center justify-between gap-2">
        <SearchBox q={search} placeholder="Buscar curso" />
        <FormDialog title="Novo curso" trigger="Novo curso" action={createCourseAction} submitLabel="Criar"><CourseFields /></FormDialog>
      </div>
      <Table>
        <TableHeader>
          <TableRow><TableHead>Nome</TableHead><TableHead>Média mínima</TableHead><TableHead>Recuperação</TableHead><TableHead>Frequência</TableHead><TableHead className="w-24"><span className="sr-only">Ações</span></TableHead></TableRow>
        </TableHeader>
        <TableBody>
          {courses.map((c) => (
            <TableRow key={c.id}>
              <TableCell>{c.name}</TableCell>
              <TableCell>{c.minAverage}</TableCell>
              <TableCell>{c.minRecoveryGrade}</TableCell>
              <TableCell>{c.minAttendancePct}%</TableCell>
              <TableCell>
                <FormDialog title="Editar curso" trigger="Editar" variant="ghost" action={updateCourseAction}><CourseFields c={c} /></FormDialog>
              </TableCell>
            </TableRow>
          ))}
          {!courses.length && <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground">Nenhum curso encontrado</TableCell></TableRow>}
        </TableBody>
      </Table>
    </div>
  );
}
