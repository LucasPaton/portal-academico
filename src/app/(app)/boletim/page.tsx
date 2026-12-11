import { Download } from "lucide-react";
import { notFound } from "next/navigation";
import { StandingBadge } from "@/components/standing-badge";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { brNum, brPct } from "@/lib/format";
import { reportCard } from "@/server/grades";
import { requireUser } from "@/server/session";

export default async function BoletimPage() {
  const user = await requireUser();
  if (user.role !== "aluno") notFound();
  const rows = await reportCard(user);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Boletim</h1>
        {/* link simples: o download é uma rota GET autenticada, sem JS */}
        <a href="/boletim/pdf" download className={buttonVariants({ variant: "outline" })}>
          <Download aria-hidden /> Baixar PDF
        </a>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Disciplina</TableHead>
            <TableHead>Turma</TableHead>
            <TableHead>Professor</TableHead>
            <TableHead>Média</TableHead>
            <TableHead>Recuperação/Final</TableHead>
            <TableHead>Frequência</TableHead>
            <TableHead>Situação</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.classId}>
              <TableCell>{r.subjectName}</TableCell>
              <TableCell>{r.className}</TableCell>
              <TableCell>{r.professorName}</TableCell>
              <TableCell>{brNum(r.standing.average)}</TableCell>
              <TableCell>{brNum(r.standing.finalGrade)}</TableCell>
              <TableCell>{r.standing.attendancePct === null ? "—" : brPct(r.standing.attendancePct)}</TableCell>
              <TableCell><StandingBadge status={r.standing.status} /></TableCell>
            </TableRow>
          ))}
          {!rows.length && (
            <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground">Você ainda não está matriculado em nenhuma turma.</TableCell></TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}
