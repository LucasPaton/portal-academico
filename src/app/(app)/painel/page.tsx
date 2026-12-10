import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser, type Role } from "@/server/session";

// Valores de exemplo; os gráficos reais chegam na Fase 6.
const indicadores: Record<Role, { label: string; valor: string; cor: string }[]> = {
  admin: [
    { label: "Alunos ativos", valor: "128", cor: "text-chart-1" },
    { label: "Turmas em andamento", valor: "14", cor: "text-chart-2" },
    { label: "Taxa de evasão", valor: "4,2%", cor: "text-chart-3" },
  ],
  professor: [
    { label: "Turmas", valor: "3", cor: "text-chart-1" },
    { label: "Frequência média", valor: "91%", cor: "text-chart-2" },
    { label: "Alunos em risco", valor: "5", cor: "text-chart-3" },
  ],
  aluno: [
    { label: "Média geral", valor: "8,1", cor: "text-chart-1" },
    { label: "Frequência", valor: "94%", cor: "text-chart-2" },
    { label: "Faltas", valor: "6", cor: "text-chart-3" },
  ],
};

export default async function PainelPage() {
  const user = await requireUser();
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Olá, {user.name}</h1>
      <div className="grid gap-4 sm:grid-cols-3">
        {indicadores[user.role].map((i) => (
          <Card key={i.label}>
            <CardHeader>
              <CardTitle className="text-sm font-medium text-muted-foreground">{i.label}</CardTitle>
            </CardHeader>
            <CardContent className={`text-3xl font-semibold ${i.cor}`}>{i.valor}</CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
