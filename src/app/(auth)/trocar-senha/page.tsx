import { Suspense } from "react";
import { requireUser } from "@/server/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TrocarSenhaForm } from "./trocar-senha-form";

async function Guard() {
  await requireUser({ allowPasswordChange: true });
  return <TrocarSenhaForm />;
}

export default function TrocarSenhaPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader><CardTitle>Defina uma nova senha</CardTitle></CardHeader>
        <CardContent><Suspense><Guard /></Suspense></CardContent>
      </Card>
    </main>
  );
}
