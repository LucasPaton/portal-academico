import { describe, expect, it } from "vitest";
import { navigationFor } from "./navigation";

describe("navigationFor", () => {
  it("todos recebem Painel primeiro", () => {
    for (const role of ["admin", "professor", "aluno"] as const) {
      expect(navigationFor(role)[0].label).toBe("Painel");
    }
  });
  it("aluno não recebe Usuários", () => {
    expect(navigationFor("aluno").map((i) => i.label)).not.toContain("Usuários");
  });
  it("admin recebe Usuários e Turmas", () => {
    const labels = navigationFor("admin").map((i) => i.label);
    expect(labels).toContain("Usuários");
    expect(labels).toContain("Turmas");
  });
  it("Boletim só para aluno", () => {
    expect(navigationFor("aluno").map((i) => i.label)).toEqual(["Painel", "Minhas turmas", "Boletim"]);
    expect(navigationFor("professor").map((i) => i.label)).not.toContain("Boletim");
  });
});
