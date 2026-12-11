"use client";

import { CopyIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { ActionResult } from "@/server/action";

/** Botão que abre um diálogo com formulário ligado a uma Server Action. Mostra a senha temporária (uma vez) se a action a devolver. */
export function FormDialog({
  title, trigger, action, children, submitLabel = "Salvar", variant = "default",
}: {
  title: string;
  trigger: React.ReactNode;
  action: (fd: FormData) => Promise<ActionResult>;
  children: React.ReactNode;
  submitLabel?: string;
  variant?: "default" | "outline" | "ghost";
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function onOpenChange(o: boolean) {
    setOpen(o);
    if (!o) { setError(null); setSecret(null); }
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    start(async () => {
      const r = await action(fd);
      if (!r.ok) return setError(r.error);
      setError(null);
      if (r.temporaryPassword) return setSecret(r.temporaryPassword);
      toast.success("Salvo com sucesso");
      setOpen(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger render={<Button variant={variant} size={variant === "default" ? "default" : "sm"} />}>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {secret && <DialogDescription>Usuário criado. Entregue a senha temporária abaixo: ela não será exibida novamente.</DialogDescription>}
        </DialogHeader>
        {secret ? (
          <>
            <div className="flex items-center gap-2">
              <code className="flex-1 rounded-lg bg-muted px-3 py-2 font-mono text-base select-all">{secret}</code>
              <Button type="button" variant="outline" size="icon" aria-label="Copiar senha"
                onClick={() => navigator.clipboard.writeText(secret).then(() => toast.success("Senha copiada"))}>
                <CopyIcon />
              </Button>
            </div>
            <DialogFooter><Button type="button" onClick={() => onOpenChange(false)}>Concluir</Button></DialogFooter>
          </>
        ) : (
          <form onSubmit={onSubmit} className="grid gap-3">
            {children}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <DialogFooter>
              <Button type="submit" disabled={pending}>{pending ? "Salvando..." : submitLabel}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
