import { expect, test, type Browser } from "@playwright/test";

async function loginAs(browser: Browser, who: "Admin" | "Aluno") {
  const page = await browser.newPage(); // contexto próprio: sessões separadas
  await page.goto("/login");
  await page.getByRole("button", { name: `Entrar como ${who}` }).click();
  await page.waitForURL("**/painel");
  return page;
}

test("gestor cria questionário; aluno responde uma vez sem ver o gabarito; resultado aparece", async ({ browser }) => {
  const title = `Questionário e2e ${Date.now()}`;
  const aluno = await loginAs(browser, "Aluno");
  await aluno.getByRole("link", { name: "Minhas turmas" }).click();
  await aluno.locator("a[href^='/turmas/']").first().click();
  await aluno.waitForURL(/\/turmas\/[0-9a-f-]{36}$/);
  const classPath = new URL(aluno.url()).pathname;

  const admin = await loginAs(browser, "Admin");
  await admin.goto(`${classPath}/questionarios/novo`);
  await admin.getByLabel("Título").fill(title);
  await admin.getByLabel("Prazo (até 23:59)").fill("2099-12-31");
  await admin.getByLabel("Enunciado").fill("Quanto é 2 + 2?");
  await admin.getByLabel("Alternativa 1 da questão 1", { exact: true }).fill("3");
  await admin.getByLabel("Alternativa 2 da questão 1", { exact: true }).fill("4");
  await admin.getByLabel("Alternativa 2 da questão 1 é a correta").check();
  await admin.getByRole("button", { name: "Criar questionário" }).click();
  await expect(admin.getByRole("link", { name: title })).toBeVisible();

  await aluno.getByRole("link", { name: "Questionários" }).click();
  await aluno.getByRole("link", { name: title }).click();
  await expect(aluno.getByText("correta")).toHaveCount(0);
  await aluno.getByLabel("4", { exact: true }).check();
  aluno.once("dialog", (d) => d.accept());
  await aluno.getByRole("button", { name: "Enviar respostas" }).click();
  await expect(aluno.getByText("Respostas enviadas. A nota e o gabarito aparecem depois do prazo.")).toBeVisible();
  await expect(aluno.getByRole("button", { name: "Enviar respostas" })).toHaveCount(0);

  await admin.getByRole("link", { name: title }).click();
  await expect(admin.getByText("100% de acerto")).toBeVisible();
});
