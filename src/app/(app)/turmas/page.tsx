import Link from "next/link";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { listMyClasses } from "@/server/catalog";
import { requireUser } from "@/server/session";

export default async function MinhasTurmasPage() {
  const user = await requireUser();
  const classes = await listMyClasses(user);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{user.role === "admin" ? "Turmas" : "Minhas turmas"}</h1>
      {!classes.length && <p className="text-muted-foreground">Nenhuma turma por aqui ainda.</p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {classes.map((c) => (
          <Link key={c.id} href={`/turmas/${c.id}`}>
            <Card className="transition-colors hover:bg-muted/50">
              <CardHeader>
                <CardTitle>{c.subjectName} - {c.name}</CardTitle>
                <p className="text-sm text-muted-foreground">{c.courseName} · {c.term} · {c.professorName}</p>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
