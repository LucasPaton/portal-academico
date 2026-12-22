import { Suspense } from "react";
import { GraduationCap } from "lucide-react";
import { connection } from "next/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LoginForm } from "./login-form";

async function Form() {
  await connection(); // DEMO_MODE é lido em runtime, não no build
  return <LoginForm demo={process.env.DEMO_MODE === "true"} />;
}

export default function LoginPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-sidebar p-4">
      <div className="flex items-center gap-2 text-sidebar-foreground">
        <GraduationCap aria-hidden className="size-8 text-sidebar-primary" />
        <span className="text-xl font-semibold">Portal Acadêmico</span>
      </div>
      <Card className="w-full max-w-sm shadow-xl">
        <CardHeader>
          <CardTitle className="text-base">Entrar</CardTitle>
          <p className="text-sm text-muted-foreground">Turmas, chamada, notas e boletim num lugar só.</p>
        </CardHeader>
        <CardContent><Suspense><Form /></Suspense></CardContent>
      </Card>
    </main>
  );
}
