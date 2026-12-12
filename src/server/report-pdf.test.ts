import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { reportCardPdf, reportRows } from "@/server/report-pdf";

const row = {
  classId: "c1",
  subjectName: "Cálculo I",
  className: "Turma A",
  term: "2027.1",
  professorName: "Prof. Ana",
  standing: { average: 6.5, finalGrade: 7.25, attendancePct: 87.5, status: "aprovado" as const },
};

describe("boletim em PDF", () => {
  it("formata as linhas em PT-BR", () => {
    expect(reportRows([row])).toEqual([
      ["Cálculo I", "Turma A", "2027.1", "Prof. Ana", "6,5", "7,25", "87,5%", "Aprovado"],
    ]);
    const vazio = { ...row, standing: { average: null, finalGrade: null, attendancePct: null, status: "cursando" as const } };
    expect(reportRows([vazio])[0].slice(4)).toEqual(["—", "—", "—", "Cursando"]);
  });

  it("gera um PDF válido com título do aluno, inclusive sem turmas e com nomes fora do Latin-1", async () => {
    for (const rows of [[row], []]) {
      const bytes = await reportCardPdf("Ana Lúcia 李", rows, new Date("2027-03-15T12:00:00Z"));
      expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
      const doc = await PDFDocument.load(bytes);
      expect(doc.getTitle()).toBe("Boletim — Ana Lúcia 李");
      expect(doc.getPageCount()).toBe(1);
    }
  });

  it("quebra página com muitas turmas", async () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ ...row, classId: `c${i}` }));
    const doc = await PDFDocument.load(await reportCardPdf("Ana", many));
    expect(doc.getPageCount()).toBeGreaterThan(1);
  });
});
