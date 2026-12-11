import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { dashboardIndicators } from "@/server/dashboard";
import { requireUser } from "@/server/session";

const cores = ["text-chart-1", "text-chart-2", "text-chart-3"];

export default async function PainelPage() {
  const user = await requireUser();
  const indicadores = await dashboardIndicators(user);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Olá, {user.name}</h1>
      <div className="grid gap-4 sm:grid-cols-3">
        {indicadores.map((i, idx) => (
          <Card key={i.label}>
            <CardHeader>
              <CardTitle className="text-sm font-medium text-muted-foreground">{i.label}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className={`text-3xl font-semibold ${cores[idx]}`}>{i.value}</div>
              {i.caption && <p className="mt-1 text-xs text-muted-foreground">{i.caption}</p>}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
