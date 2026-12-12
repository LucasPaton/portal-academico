import Link from "next/link";
import { cn } from "cn";

const TABS = [
  { key: "alunos", label: "Alunos", href: "" },
  { key: "aulas", label: "Aulas", href: "/aulas" },
  { key: "notas", label: "Notas", href: "/notas" },
  { key: "questionarios", label: "Questionários", href: "/questionarios" },
] as const;

export function ClassTabs({ classId, active }: { classId: string; active: (typeof TABS)[number]["key"] }) {
  return (
    <nav aria-label="Seções da turma" className="flex gap-1 border-b">
      {TABS.map((t) => (
        <Link key={t.key} href={`/turmas/${classId}${t.href}`} aria-current={t.key === active ? "page" : undefined}
          className={cn("-mb-px border-b-2 px-3 py-2 text-sm font-medium",
            t.key === active ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
