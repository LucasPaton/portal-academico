"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/server/action";

/** Formulário vazio no cabeçalho da coluna; os inputs da coluna o referenciam pelo atributo `form`. */
export function GradeColumnForm({ id, action, label }: { id: string; label: string; action: (fd: FormData) => Promise<ActionResult> }) {
  const [pending, start] = useTransition();
  return (
    <form id={id} onSubmit={(e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      start(async () => {
        const r = await action(fd);
        if (r.ok) toast.success("Notas salvas");
        else toast.error(r.error);
      });
    }}>
      <Button type="submit" aria-label={label} size="sm" variant="outline" disabled={pending}>{pending ? "Salvando..." : "Salvar"}</Button>
    </form>
  );
}
