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
