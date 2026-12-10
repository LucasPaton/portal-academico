"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { FormState } from "../login/actions";
import { trocarSenha } from "./actions";

export function TrocarSenhaForm() {
  const [state, action, pending] = useActionState(trocarSenha, {} as FormState);
  return (
    <form action={action} className="space-y-4">
      {[["atual", "Senha atual", "current-password"], ["nova", "Nova senha (mín. 8 caracteres)", "new-password"], ["confirmacao", "Confirme a nova senha", "new-password"]].map(([n, l, ac]) => (
        <div key={n} className="space-y-2">
          <Label htmlFor={n}>{l}</Label>
          <Input id={n} name={n} type="password" autoComplete={ac} minLength={n === "atual" ? undefined : 8} required />
        </div>
      ))}
      {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" className="w-full" disabled={pending}>Salvar senha</Button>
    </form>
  );
}
