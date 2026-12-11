import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ActionButton } from "@/components/action-button";
import { ClassTabs } from "@/components/class-tabs";
import { FormDialog } from "@/components/form-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { brDate } from "@/lib/format";
import { canManageClass } from "@/server/authz";
import { getClassDetail } from "@/server/catalog";
import { listLessons } from "@/server/lessons";
import { requireUser } from "@/server/session";
import { createLessonAction, deleteLessonAction } from "../actions";

export default async function AulasPage(props: PageProps<"/turmas/[id]/aulas">) {
  const user = await requireUser();
  const { id } = await props.params;
  if (!z.uuid().safeParse(id).success) notFound();
  if (!(await canManageClass(user, id))) notFound();
  const [detail, lessons] = await Promise.all([getClassDetail(user, id), listLessons(user, id)]);
  const total = detail.students.length;
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">{detail.subject.name} - {detail.class.name}</h1>
        <p className="text-sm text-muted-foreground">{detail.course.name} · {detail.class.term}</p>
      </div>
      <ClassTabs classId={id} active="aulas" />
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-medium">Aulas ({lessons.length})</h2>
        <FormDialog title="Nova aula" trigger="Nova aula" action={createLessonAction.bind(null, id)} submitLabel="Criar aula">
          <div className="grid gap-1.5">
            <Label htmlFor="lesson-date">Data</Label>
            <Input id="lesson-date" name="date" type="date" required />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="lesson-topic">Conteúdo</Label>
            <Input id="lesson-topic" name="topic" required maxLength={200} />
          </div>
        </FormDialog>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-32">Data</TableHead>
            <TableHead>Conteúdo</TableHead>
            <TableHead>Chamada</TableHead>
            <TableHead className="w-24"><span className="sr-only">Ações</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {lessons.map((l) => (
            <TableRow key={l.id}>
              <TableCell>{brDate(l.date)}</TableCell>
              <TableCell><Link href={`/turmas/${id}/aulas/${l.id}`} className="underline-offset-4 hover:underline">{l.topic}</Link></TableCell>
              <TableCell>{l.recorded > 0 ? `chamada feita ${l.recorded}/${total}` : "pendente"}</TableCell>
              <TableCell>
                <ActionButton action={deleteLessonAction.bind(null, id, l.id)} confirm="Excluir aula? A chamada dessa aula também será apagada.">Excluir</ActionButton>
              </TableCell>
            </TableRow>
          ))}
          {!lessons.length && <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground">Nenhuma aula cadastrada</TableCell></TableRow>}
        </TableBody>
      </Table>
    </div>
  );
}
