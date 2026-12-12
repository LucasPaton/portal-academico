import { PDFDocument, rgb, StandardFonts, type PDFFont } from "pdf-lib";
import { brNum, brPct } from "@/lib/format";
import type { reportCard } from "@/server/grades";
import { statusLabel } from "@/server/standing";

type Row = Awaited<ReturnType<typeof reportCard>>[number];

const HEAD = ["Disciplina", "Turma", "Período", "Professor", "Média", "Final", "Frequência", "Situação"];
const WIDTHS = [170, 90, 55, 140, 50, 50, 70, 130]; // soma 755 cabe no A4 paisagem com margem
const [W, H, M] = [841.89, 595.28, 40];
const LINE = 20;

/** Células do boletim já formatadas em PT-BR. */
export function reportRows(rows: Row[]): string[][] {
  return rows.map((r) => [
    r.subjectName,
    r.className,
    r.term,
    r.professorName,
    brNum(r.standing.average),
    brNum(r.standing.finalGrade),
    r.standing.attendancePct === null ? "—" : brPct(r.standing.attendancePct),
    statusLabel(r.standing.status),
  ]);
}

// As fontes padrão do PDF usam WinAnsi (Latin-1 + alguns símbolos): o resto vira "?".
const winAnsi = (t: string) => t.replace(/[^\x20-\x7e\xa0-\xff—–]/g, "?");

/** Corta o texto para caber na largura, com reticências. */
function fit(t: string, font: PDFFont, size: number, max: number) {
  let s = winAnsi(t);
  if (font.widthOfTextAtSize(s, size) <= max) return s;
  while (s && font.widthOfTextAtSize(`${s}…`, size) > max) s = s.slice(0, -1);
  return `${s}…`;
}

/** Boletim do aluno em PDF (A4 paisagem), gerado só com JS (roda em serverless). */
export async function reportCardPdf(studentName: string, rows: Row[], now = new Date()) {
  const doc = await PDFDocument.create();
  doc.setTitle(`Boletim — ${studentName}`);
  doc.setLanguage("pt-BR");
  doc.setCreator("Portal Acadêmico");
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const emitted = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Sao_Paulo" }).format(now);

  let page = doc.addPage([W, H]);
  let y = H - M;
  const text = (t: string, x: number, size: number, f = font, color = rgb(0, 0, 0)) =>
    page.drawText(t, { x, y, size, font: f, color });
  const tableHead = () => {
    let x = M;
    HEAD.forEach((h, i) => {
      text(h, x, 9, bold);
      x += WIDTHS[i];
    });
    y -= 6;
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.5, color: rgb(0.6, 0.6, 0.6) });
    y -= LINE - 6;
  };

  text("Portal Acadêmico — Boletim", M, 18, bold);
  y -= 26;
  text(fit(`Aluno: ${studentName}`, font, 11, W - 2 * M), M, 11);
  y -= 16;
  text(`Emitido em ${emitted}`, M, 9, font, rgb(0.35, 0.35, 0.35));
  y -= 30;
  tableHead();

  const body = reportRows(rows);
  if (!body.length) text("Nenhuma turma matriculada.", M, 10);
  for (const cells of body) {
    if (y < M) {
      page = doc.addPage([W, H]);
      y = H - M;
      tableHead();
    }
    let x = M;
    cells.forEach((c, i) => {
      text(fit(c, font, 9, WIDTHS[i] - 6), x, 9);
      x += WIDTHS[i];
    });
    y -= LINE;
  }
  return doc.save();
}
