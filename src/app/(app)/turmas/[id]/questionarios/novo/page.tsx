import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { canManageClass } from "@/server/authz";
import { getClassDetail } from "@/server/catalog";
import { requireUser } from "@/server/session";
import { createQuizAction } from "../actions";
import { QuizBuilder } from "../quiz-builder";

export default async function NovoQuestionarioPage(props: PageProps<"/turmas/[id]/questionarios/novo">) {
  const user = await requireUser();
  const { id } = await props.params;
  if (!z.uuid().safeParse(id).success) notFound();
  if (!(await canManageClass(user, id))) notFound();
  const detail = await getClassDetail(user, id);
  const back = `/turmas/${id}/questionarios`;
  return (
    <div className="max-w-3xl space-y-4">
      <div>
        <Link href={back} className="text-sm text-muted-foreground hover:underline">← Questionários</Link>
        <h1 className="text-2xl font-semibold">Novo questionário</h1>
        <p className="text-sm text-muted-foreground">{detail.subject.name} - {detail.class.name} · depois de criado, o questionário não pode ser editado</p>
      </div>
      <QuizBuilder action={createQuizAction.bind(null, id)} backHref={back} />
    </div>
  );
}
