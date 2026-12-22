import { Badge } from "@/components/ui/badge";
import { statusLabel, type Status } from "@/server/standing";

const STYLE: Record<Status, string> = {
  aprovado: "bg-chart-2/15 text-chart-2",
  recuperacao: "bg-primary/15 text-accent-foreground",
  reprovado_nota: "bg-chart-3/15 text-chart-3",
  reprovado_falta: "bg-chart-3/15 text-chart-3",
  cursando: "bg-secondary text-secondary-foreground",
};

export function StandingBadge({ status }: { status: Status }) {
  return <Badge variant="outline" className={`border-transparent ${STYLE[status]}`}>{statusLabel(status)}</Badge>;
}
