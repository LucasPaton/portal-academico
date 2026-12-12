import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ActionButton } from "@/components/action-button";
import { ClassTabs } from "@/components/class-tabs";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { brDateTime } from "@/lib/format";
import { canManageClass, ForbiddenError } from "@/server/authz";
import { getClassDetail } from "@/server/catalog";
import { listQuizzes } from "@/server/quizzes";
import { requireUser } from "@/server/session";
import { deleteQuizAction } from "./actions";

export default async function QuestionariosPage(props: PageProps<"/turmas/[id]/questionarios">) {
  const user = await requireUser();
  const { id } = await props.params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [detail, list] = await Promise.all([getClassDetail(user, id), listQuizzes(user, id)]).catch((e) => {
    if (e instanceof ForbiddenError) notFound();
    throw e;
  });
  const manages = await canManageClass(user, id);
  const link = (quizId: string, text: string) => (
    <Link href={`/turmas/${id}/questionarios/${quizId}`} className="underline-offset-4 hover:underline">{text}</Link>
  );
  return (
    <div className="space-y-4">
      <div>
        {!manages && <Link href={`/turmas/${id}`} className="text-sm text-muted-foreground hover:underline">← Turma</Link>}
        <h1 className="text-2xl font-semibold">{detail.subject.name} - {detail.class.name}</h1>
        <p className="text-sm text-muted-foreground">{detail.course.name} · {detail.class.term}</p>
      </div>
      {manages && <ClassTabs classId={id} active="questionarios" />}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-medium">Questionários ({list.length})</h2>
        {manages && <Link href={`/turmas/${id}/questionarios/novo`} className={buttonVariants()}>Novo questionário</Link>}
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Título</TableHead>
            <TableHead>Prazo</TableHead>
            <TableHead>Questões</TableHead>
            <TableHead>{manages ? "Respostas" : "Situação"}</TableHead>
            {manages && <TableHead className="w-24"><span className="sr-only">Ações</span></TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {list.map((q) => (
            <TableRow key={q.id}>
              <TableCell>{link(q.id, q.title)}</TableCell>
              <TableCell>
                {brDateTime(q.dueAt)}
                {q.closed && <Badge variant="outline" className="ml-2">Encerrado</Badge>}
              </TableCell>
              <TableCell>{q.questionCount}</TableCell>
              {"enrolled" in q ? (
                <>
                  <TableCell>{q.submissions}/{q.enrolled}</TableCell>
                  <TableCell>
                    <ActionButton action={deleteQuizAction.bind(null, id, q.id)}
                      confirm="Excluir questionário? As respostas dos alunos também serão apagadas.">Excluir</ActionButton>
                  </TableCell>
                </>
              ) : (
                <TableCell>
                  {q.closed
                    ? q.submitted ? `Nota ${q.score}/${q.questionCount}` : "Não respondido"
                    : q.submitted ? "Respostas enviadas" : link(q.id, "Responder")}
                </TableCell>
              )}
            </TableRow>
          ))}
          {!list.length && <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground">Nenhum questionário</TableCell></TableRow>}
        </TableBody>
      </Table>
    </div>
  );
}
