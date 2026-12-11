import { expect, test } from "@playwright/test";

test("professor faz a chamada de uma nova aula", async ({ page }) => {
  const topic = `Aula e2e ${Date.now()}`;
  await page.goto("/login");
  await page.getByRole("button", { name: "Entrar como Professor" }).click();
  await page.getByRole("link", { name: "Minhas turmas" }).click();
  await page.locator("a[href^='/turmas/']").first().click();
  await page.getByRole("link", { name: "Aulas", exact: true }).click();
  await page.getByRole("button", { name: "Nova aula" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Data").fill("2027-06-01");
  await dialog.getByLabel("Conteúdo").fill(topic);
  await dialog.getByRole("button", { name: "Criar aula" }).click();
  await page.getByRole("link", { name: topic }).click();
  await page.getByRole("button", { name: "Salvar chamada" }).click();
  await expect(page.getByText("Chamada salva")).toBeVisible();
  await page.getByRole("link", { name: "← Aulas" }).click();
  await expect(page.getByRole("row", { name: new RegExp(topic) })).toContainText("chamada feita");
});

test("professor lança nota 8,5 e a média recalcula", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Entrar como Professor" }).click();
  await page.getByRole("link", { name: "Minhas turmas" }).click();
  await page.locator("a[href^='/turmas/']").first().click();
  await page.getByRole("link", { name: "Notas", exact: true }).click();
  const row = page.getByRole("row").filter({ has: page.getByLabel(/^Prova 1 - /) }).last();
  const input = row.getByLabel(/^Prova 1 - /);
  const media = row.getByRole("cell").nth(5); // aluno, 3 provas, recuperação, média
  const before = await media.innerText();
  const novo = (await input.inputValue()) === "8,5" ? "9" : "8,5"; // independe do estado do banco
  await input.fill(novo);
  await page.getByRole("button", { name: "Salvar notas de Prova 1" }).click();
  await expect(page.getByText("Notas salvas")).toBeVisible();
  await page.reload();
  await expect(row.getByLabel(/^Prova 1 - /)).toHaveValue(novo);
  if (before !== "—") await expect(media).not.toHaveText(before);
});

test("aluno vê Aprovado e Recuperação no boletim", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Entrar como Aluno" }).click();
  await page.getByRole("link", { name: "Boletim" }).click();
  await expect(page.getByRole("heading", { name: "Boletim" })).toBeVisible();
  await expect(page.getByText("Aprovado", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Recuperação", { exact: true }).first()).toBeVisible();
});
