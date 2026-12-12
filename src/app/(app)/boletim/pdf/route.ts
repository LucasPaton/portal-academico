import { reportCard } from "@/server/grades";
import { reportCardPdf } from "@/server/report-pdf";
import { getCurrentUser } from "@/server/session";

/** Boletim em PDF: só o aluno logado, só o próprio. Qualquer outro caso → 404 (não revela a rota). */
export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "aluno" || user.mustChangePassword) return new Response("Não encontrado", { status: 404 });
  const pdf = await reportCardPdf(user.name, await reportCard(user));
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="boletim.pdf"',
      "Cache-Control": "private, no-store",
    },
  });
}
