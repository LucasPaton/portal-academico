import { resolveDriver } from "./driver";

describe("resolveDriver", () => {
  it("postgres e postgresql", () => {
    expect(resolveDriver("postgres://a/b")).toEqual({ kind: "postgres", url: "postgres://a/b" });
    expect(resolveDriver("postgresql://a/b").kind).toBe("postgres");
  });
  it("pglite memory e diretório", () => {
    expect(resolveDriver("pglite:memory")).toEqual({ kind: "pglite", dir: undefined });
    expect(resolveDriver("pglite:./x")).toEqual({ kind: "pglite", dir: "./x" });
  });
  it("ausente em dev usa pglite em memória", () => {
    expect(resolveDriver(undefined, "development")).toEqual({ kind: "pglite", dir: undefined });
  });
  it("URL inválida lança", () => {
    for (const u of ["postgre://x", "Postgres://x", " postgres://x", ""]) {
      expect(() => resolveDriver(u)).toThrow(/inválida/);
    }
  });
  it("ausente em produção lança", () => {
    expect(() => resolveDriver(undefined, "production")).toThrow(/obrigatória/);
  });
});
