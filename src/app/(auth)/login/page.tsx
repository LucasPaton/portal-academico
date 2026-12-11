import { Suspense } from "react";
import { connection } from "next/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LoginForm } from "./login-form";

async function Form() {
  await connection(); // DEMO_MODE é lido em runtime, não no build
  return <LoginForm demo={process.env.DEMO_MODE === "true"} />;
}

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader><CardTitle>Entrar no Portal Acadêmico</CardTitle></CardHeader>
        <CardContent><Suspense><Form /></Suspense></CardContent>
      </Card>
    </main>
  );
}
