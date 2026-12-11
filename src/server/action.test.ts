import { describe, expect, it } from "vitest";
import { grade } from "@/server/action";

describe("grade", () => {
  const p = (v: unknown) => grade().safeParse(v);
  it("aceita vírgula e ponto", () => {
    expect(p("7,5")).toMatchObject({ success: true, data: 7.5 });
    expect(p("7.5")).toMatchObject({ success: true, data: 7.5 });
    expect(p(" 10 ")).toMatchObject({ success: true, data: 10 });
  });
  it("vazio vira null", () => {
    expect(p("")).toMatchObject({ success: true, data: null });
    expect(p("  ")).toMatchObject({ success: true, data: null });
  });
  it("recusa fora da faixa", () => {
    for (const v of ["11", "-1"]) expect(p(v).error?.issues[0].message).toBe("Nota deve estar entre 0 e 10");
  });
  it("recusa não numérico", () => {
    for (const v of ["abc", "7,5x", "1,2,3"]) expect(p(v).error?.issues[0].message).toBe("Nota inválida");
  });
});

import { bracketed, parseGrades, parseRollCall } from "@/server/action";

describe("parsers de formulário", () => {
  const A = "11111111-1111-4111-8111-111111111111";
  const B = "22222222-2222-4222-8222-222222222222";
  const fd = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
  it("bracketed extrai ids", () => {
    expect(bracketed(fd({ [`status[${A}]`]: "falta", outro: "x", "status[]": "y" }), "status")).toEqual([[A, "falta"]]);
  });
  it("parseRollCall", () => {
    expect(parseRollCall(fd({ [`status[${A}]`]: "falta", [`status[${B}]`]: "presente" }))).toEqual([
      { studentId: A, status: "falta" }, { studentId: B, status: "presente" }]);
    expect(() => parseRollCall(fd({}))).toThrow("Nenhum aluno para salvar");
    expect(() => parseRollCall(fd({ [`status[${A}]`]: "xx" }))).toThrow("Status inválido");
    expect(() => parseRollCall(fd({ "status[abc]": "falta" }))).toThrow("Aluno inválido");
  });
  it("parseGrades", () => {
    expect(parseGrades(fd({ [`grade[${A}]`]: "7,5", [`grade[${B}]`]: "" }))).toEqual([
      { studentId: A, value: 7.5 }, { studentId: B, value: null }]);
    expect(() => parseGrades(fd({}))).toThrow("Nenhum aluno para salvar");
    expect(() => parseGrades(fd({ [`grade[${A}]`]: "11" }))).toThrow("Nota deve estar entre 0 e 10");
    expect(() => parseGrades(fd({ "grade[x]": "5" }))).toThrow("Aluno inválido");
  });
});
