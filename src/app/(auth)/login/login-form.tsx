"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { login, loginAsDemo, type FormState } from "./actions";

export function LoginForm({ demo }: { demo: boolean }) {
  const [state, action, pending] = useActionState(login, {} as FormState);
  const [demoState, demoAction] = useActionState(
    async (_: FormState, role: "admin" | "professor" | "aluno") => loginAsDemo(role),
    {} as FormState,
  );
  const error = state.error ?? demoState.error;
  return (
    <div className="space-y-4">
      <form action={action} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">E-mail</Label>
          <Input id="email" name="email" type="email" autoComplete="username" required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Senha</Label>
          <Input id="password" name="password" type="password" autoComplete="current-password" required />
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" className="w-full" disabled={pending}>Entrar</Button>
      </form>
      {demo && (
        <div className="grid gap-2">
          {(["admin", "professor", "aluno"] as const).map((r) => (
            <form key={r} action={() => demoAction(r)}>
              <Button type="submit" variant="outline" className="w-full">
                Entrar como {r === "admin" ? "Admin" : r === "professor" ? "Professor" : "Aluno"}
              </Button>
            </form>
          ))}
        </div>
      )}
    </div>
  );
}
