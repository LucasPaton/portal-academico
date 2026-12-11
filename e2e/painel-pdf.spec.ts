import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

const entrar = async (page: import("@playwright/test").Page, papel: string) => {
  await page.goto("/login");
  await page.getByRole("button", { name: `Entrar como ${papel}` }).click();
  await expect(page.getByRole("heading", { name: /^Olá/ })).toBeVisible();
};

test("painel mostra os gráficos de cada papel", async ({ page }) => {
  const esperado: Record<string, string[]> = {
    Admin: ["Alunos por curso", "Situação das matrículas"],
    Professor: ["Média por turma", "Frequência por turma", "Alunos em risco"],
    Aluno: ["Média por disciplina", "Frequência por disciplina"],
  };
  for (const [papel, titulos] of Object.entries(esperado)) {
    await page.context().clearCookies();
    await entrar(page, papel);
    for (const t of titulos) await expect(page.locator("[data-slot=card-title]", { hasText: t }).first()).toBeVisible();
    await expect(page.locator("[data-slot=chart] svg").first()).toBeVisible();
  }
});

test("aluno baixa o boletim em PDF", async ({ page }) => {
  await entrar(page, "Aluno");
  await page.getByRole("link", { name: "Boletim" }).click();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Baixar PDF" }).click()]);
  expect(download.suggestedFilename()).toBe("boletim.pdf");
  const bytes = await readFile(await download.path());
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
});

test("professor não acessa o PDF do boletim", async ({ page }) => {
  await entrar(page, "Professor");
  expect((await page.request.get("/boletim/pdf")).status()).toBe(404);
});
