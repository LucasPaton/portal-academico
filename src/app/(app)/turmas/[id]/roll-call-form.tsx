"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/server/action";

const OPTIONS = [
  { value: "presente", label: "Presente" },
  { value: "falta", label: "Falta" },
  { value: "justificada", label: "Justificada" },
] as const;
type Status = (typeof OPTIONS)[number]["value"];

export function RollCallForm({ students, action }: {
  students: { studentId: string; name: string; status: Status | null }[];
  action: (fd: FormData) => Promise<ActionResult>;
}) {
  const [values, setValues] = useState<Record<string, Status>>(
    Object.fromEntries(students.map((s) => [s.studentId, s.status ?? "presente"])),
  );
  const [pending, start] = useTransition();

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    start(async () => {
      const r = await action(fd);
      if (r.ok) toast.success("Chamada salva");
      else toast.error(r.error);
    });
  }

  if (!students.length) return <p className="text-sm text-muted-foreground">Nenhum aluno matriculado</p>;
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm"
          onClick={() => setValues(Object.fromEntries(students.map((s) => [s.studentId, "presente"])))}>
          Todos presentes
        </Button>
        <Button type="submit" size="sm" disabled={pending}>{pending ? "Salvando..." : "Salvar chamada"}</Button>
      </div>
      <ul className="divide-y rounded-lg border">
        {students.map((s) => (
          <li key={s.studentId}>
            <fieldset className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <legend className="sr-only">{s.name}</legend>
              <span className="text-sm" aria-hidden>{s.name}</span>
              <div className="flex gap-1">
                {OPTIONS.map((o) => (
                  <label key={o.value}
                    className="cursor-pointer rounded-md border px-3 py-1 text-sm has-checked:border-primary has-checked:bg-primary/10 has-checked:font-medium has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50">
                    <input type="radio" className="sr-only" name={`status[${s.studentId}]`} value={o.value}
                      checked={values[s.studentId] === o.value}
                      onChange={() => setValues((v) => ({ ...v, [s.studentId]: o.value }))} />
                    {o.label}
                  </label>
                ))}
              </div>
            </fieldset>
          </li>
        ))}
      </ul>
    </form>
  );
}
