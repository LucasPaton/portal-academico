"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ActionResult } from "@/server/action";

type Question = { prompt: string; options: string[]; correctIndex: number };
const blank = (): Question => ({ prompt: "", options: ["", ""], correctIndex: 0 });

export function QuizBuilder({ action, backHref }: { action: (fd: FormData) => Promise<ActionResult>; backHref: string }) {
  const [questions, setQuestions] = useState<Question[]>([blank()]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const edit = (i: number, f: (q: Question) => Question) => setQuestions((qs) => qs.map((q, k) => (k === i ? f(q) : q)));

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    fd.set("questions", JSON.stringify(questions));
    start(async () => {
      const r = await action(fd);
      if (!r.ok) return setError(r.error);
      toast.success("Questionário criado");
      router.push(backHref);
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
        <div className="grid gap-1.5">
          <Label htmlFor="quiz-title">Título</Label>
          <Input id="quiz-title" name="title" required maxLength={100} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="quiz-due">Prazo (até 23:59)</Label>
          <Input id="quiz-due" name="dueDate" type="date" required />
        </div>
      </div>
      <ol className="space-y-3">
        {questions.map((q, i) => (
          <li key={i} className="space-y-3 rounded-lg border p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-medium">Questão {i + 1}</h2>
              {questions.length > 1 && (
                <Button type="button" variant="ghost" size="sm" onClick={() => setQuestions((qs) => qs.filter((_, k) => k !== i))}>
                  Remover questão
                </Button>
              )}
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={`q${i}-prompt`}>Enunciado</Label>
              <textarea id={`q${i}-prompt`} required maxLength={1000} rows={2} value={q.prompt}
                onChange={(e) => edit(i, (x) => ({ ...x, prompt: e.target.value }))}
                className="w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30" />
            </div>
            <fieldset className="space-y-2">
              <legend className="text-sm text-muted-foreground">Alternativas (marque a correta)</legend>
              {q.options.map((o, j) => (
                <div key={j} className="flex items-center gap-2">
                  <input type="radio" name={`q${i}-correct`} checked={q.correctIndex === j} className="size-4 accent-primary"
                    aria-label={`Alternativa ${j + 1} da questão ${i + 1} é a correta`}
                    onChange={() => edit(i, (x) => ({ ...x, correctIndex: j }))} />
                  <Input required maxLength={200} value={o} aria-label={`Alternativa ${j + 1} da questão ${i + 1}`}
                    onChange={(e) => edit(i, (x) => ({ ...x, options: x.options.map((y, k) => (k === j ? e.target.value : y)) }))} />
                  {q.options.length > 2 && (
                    <Button type="button" variant="ghost" size="sm" aria-label={`Remover alternativa ${j + 1} da questão ${i + 1}`}
                      onClick={() => edit(i, (x) => ({
                        ...x,
                        options: x.options.filter((_, k) => k !== j),
                        correctIndex: x.correctIndex === j ? 0 : x.correctIndex > j ? x.correctIndex - 1 : x.correctIndex,
                      }))}>
                      ✕
                    </Button>
                  )}
                </div>
              ))}
              {q.options.length < 6 && (
                <Button type="button" variant="outline" size="sm" onClick={() => edit(i, (x) => ({ ...x, options: [...x.options, ""] }))}>
                  Adicionar alternativa
                </Button>
              )}
            </fieldset>
          </li>
        ))}
      </ol>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2">
        {questions.length < 50 && (
          <Button type="button" variant="outline" onClick={() => setQuestions((qs) => [...qs, blank()])}>Adicionar questão</Button>
        )}
        <Button type="submit" disabled={pending}>{pending ? "Salvando..." : "Criar questionário"}</Button>
      </div>
    </form>
  );
}
