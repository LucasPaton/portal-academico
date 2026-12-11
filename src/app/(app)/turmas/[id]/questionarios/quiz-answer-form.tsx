"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/server/action";

export function QuizAnswerForm({ questions, action }: {
  questions: { id: string; prompt: string; options: string[] }[];
  action: (fd: FormData) => Promise<ActionResult>;
}) {
  const [pending, start] = useTransition();
  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!window.confirm("Enviar respostas? Só é possível responder uma vez.")) return;
    const fd = new FormData(e.currentTarget);
    start(async () => {
      const r = await action(fd);
      if (r.ok) toast.success("Respostas enviadas");
      else toast.error(r.error);
    });
  }
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <ol className="space-y-3">
        {questions.map((q, i) => (
          <li key={q.id}>
            <fieldset className="space-y-2 rounded-lg border p-4">
              <legend className="sr-only">Questão {i + 1}</legend>
              <p className="font-medium"><span className="text-muted-foreground">{i + 1}.</span> {q.prompt}</p>
              {q.options.map((o, j) => (
                <label key={j} className="flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm has-checked:border-primary has-checked:bg-primary/10">
                  <input type="radio" name={`answer[${q.id}]`} value={j} required className="size-4 accent-primary" />
                  {o}
                </label>
              ))}
            </fieldset>
          </li>
        ))}
      </ol>
      <Button type="submit" disabled={pending}>{pending ? "Enviando..." : "Enviar respostas"}</Button>
    </form>
  );
}
