import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { FormDialog } from "@/components/form-dialog";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { brDateTime, brNumber } from "@/lib/format";
import { canManageClass, ForbiddenError } from "@/server/authz";
import { quizForStudent, quizResults } from "@/server/quizzes";
import { requireUser } from "@/server/session";
import { publishQuizGradesAction, submitQuizAction } from "../actions";
import { QuizAnswerForm } from "../quiz-answer-form";

const forbidden = (e: unknown): never => {
  if (e instanceof ForbiddenError) notFound();
  throw e;
};

function Header({ classId, title, dueAt, closed }: { classId: string; title: string; dueAt: Date; closed: boolean }) {
  return (
    <div>
      <Link href={`/turmas/${classId}/questionarios`} className="text-sm text-muted-foreground hover:underline">← Questionários</Link>
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="text-sm text-muted-foreground">
        Prazo: {brDateTime(dueAt)} {closed && <Badge variant="outline" className="ml-1">Encerrado</Badge>}
      </p>
    </div>
  );
}

export default async function QuestionarioPage(props: PageProps<"/turmas/[id]/questionarios/[quizId]">) {
  const user = await requireUser();
  const { id, quizId } = await props.params;
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(quizId).success) notFound();
  if (await canManageClass(user, id)) return <Results classId={id} quizId={quizId} user={user} />;

  const quiz = await quizForStudent(user, quizId).catch(forbidden);
  if (quiz.classId !== id) notFound();
  return (
    <div className="max-w-3xl space-y-4">
      <Header classId={id} title={quiz.title} dueAt={quiz.dueAt} closed={quiz.closed} />
      {!quiz.closed && !quiz.submitted && (
        <QuizAnswerForm questions={quiz.questions} action={submitQuizAction.bind(null, id, quizId)} />
      )}
      {!quiz.closed && quiz.submitted && (
        <p className="rounded-lg border p-4 text-sm">Respostas enviadas. A nota e o gabarito aparecem depois do prazo.</p>
      )}
      {quiz.closed && (
        <>
          <p className="rounded-lg border p-4 text-sm">
            {quiz.result ? <>Sua nota: <strong className="text-lg">{quiz.result.score}/{quiz.result.total}</strong></> : "Você não respondeu este questionário."}
          </p>
          <ol className="space-y-3">
            {quiz.questions.map((q, i) => (
              <li key={q.id} className="space-y-2 rounded-lg border p-4">
                <p className="font-medium"><span className="text-muted-foreground">{i + 1}.</span> {q.prompt}</p>
                <ul className="space-y-1 text-sm">
                  {q.options.map((o, j) => {
                    const mine = quiz.result?.answers[i] === j;
                    const right = q.correctIndex === j;
                    return (
                      <li key={j} className={`rounded-md border px-3 py-2 ${right ? "border-chart-2 bg-chart-2/10" : mine ? "border-chart-3 bg-chart-3/10" : ""}`}>
                        {o}
                        {right && <span className="ml-2 font-medium text-chart-2">✓ correta</span>}
                        {mine && <span className="ml-2 text-muted-foreground">(sua resposta)</span>}
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}

async function Results({ classId, quizId, user }: { classId: string; quizId: string; user: Awaited<ReturnType<typeof requireUser>> }) {
  const r = await quizResults(user, quizId).catch(forbidden);
  if (r.quiz.classId !== classId) notFound();
  return (
    <div className="max-w-4xl space-y-4">
      <Header classId={classId} title={r.quiz.title} dueAt={r.quiz.dueAt} closed={r.quiz.closed} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-medium">Resultados ({r.submissions}/{r.students.length} respostas)</h2>
        {r.quiz.closed && (
          r.quiz.assessmentId ? (
            <FormDialog title="Atualizar notas no boletim" trigger="Atualizar notas no boletim" variant="outline"
              action={publishQuizGradesAction.bind(null, classId, quizId)} submitLabel="Atualizar">
              <p className="text-sm text-muted-foreground">Regrava a nota (acertos/total × 10) de quem respondeu na avaliação vinculada.</p>
            </FormDialog>
          ) : (
            <FormDialog title="Lançar no boletim" trigger="Lançar no boletim" variant="outline"
              action={publishQuizGradesAction.bind(null, classId, quizId)} submitLabel="Lançar notas">
              <p className="text-sm text-muted-foreground">Cria uma avaliação com o nome do questionário e lança acertos/total × 10 para quem respondeu.</p>
              <div className="grid gap-1.5">
                <Label htmlFor="quiz-weight">Peso</Label>
                <Input id="quiz-weight" name="weight" type="text" inputMode="decimal" defaultValue="1" required />
              </div>
            </FormDialog>
          )
        )}
      </div>
      <ol className="space-y-3">
        {r.questions.map((q, i) => (
          <li key={q.id} className="space-y-2 rounded-lg border p-4">
            <div className="flex items-start justify-between gap-2">
              <p className="font-medium"><span className="text-muted-foreground">{i + 1}.</span> {q.prompt}</p>
              <span className="shrink-0 text-sm font-semibold">{q.correctPct === null ? "—" : `${brNumber.format(q.correctPct)}% de acerto`}</span>
            </div>
            <ul className="space-y-1 text-sm">
              {q.options.map((o, j) => (
                <li key={j} className={`flex justify-between rounded-md border px-3 py-1.5 ${q.correctIndex === j ? "border-chart-2 bg-chart-2/10" : ""}`}>
                  <span>{o}{q.correctIndex === j && <span className="ml-2 font-medium text-chart-2">✓ correta</span>}</span>
                  <span className="text-muted-foreground">{q.counts[j]}</span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      <Table>
        <TableHeader><TableRow><TableHead>Aluno</TableHead><TableHead>Acertos</TableHead></TableRow></TableHeader>
        <TableBody>
          {r.students.map((s) => (
            <TableRow key={s.id}>
              <TableCell>{s.name}</TableCell>
              <TableCell>{s.score === null ? "Não respondeu" : `${s.score}/${r.total}`}</TableCell>
            </TableRow>
          ))}
          {!r.students.length && <TableRow><TableCell colSpan={2} className="text-center text-muted-foreground">Nenhum aluno matriculado</TableCell></TableRow>}
        </TableBody>
      </Table>
    </div>
  );
}
