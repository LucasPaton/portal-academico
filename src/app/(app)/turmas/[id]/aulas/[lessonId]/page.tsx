import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { brDate } from "@/lib/format";
import { canManageClass, ForbiddenError } from "@/server/authz";
import { getRollCall, listLessons } from "@/server/lessons";
import { requireUser } from "@/server/session";
import { saveRollCallAction } from "../../actions";
import { RollCallForm } from "../../roll-call-form";

export default async function ChamadaPage(props: PageProps<"/turmas/[id]/aulas/[lessonId]">) {
  const user = await requireUser();
  const { id, lessonId } = await props.params;
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(lessonId).success) notFound();
  if (!(await canManageClass(user, id))) notFound();
  // A aula precisa pertencer à turma da URL.
  const lesson = (await listLessons(user, id)).find((l) => l.id === lessonId);
  if (!lesson) notFound();
  const students = await getRollCall(user, lessonId).catch((e) => {
    if (e instanceof ForbiddenError) notFound();
    throw e;
  });
  return (
    <div className="space-y-4">
      <div>
        <Link href={`/turmas/${id}/aulas`} className="text-sm text-muted-foreground hover:underline">← Aulas</Link>
        <h1 className="text-2xl font-semibold">Chamada · {brDate(lesson.date)}</h1>
        <p className="text-sm text-muted-foreground">{lesson.topic}</p>
      </div>
      <RollCallForm students={students} action={saveRollCallAction.bind(null, id, lessonId)} />
    </div>
  );
}
