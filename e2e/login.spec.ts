import { expect, test } from "@playwright/test";

test("aluno vê suas turmas e não vê Usuários", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Entrar como Aluno" }).click();
  await page.getByRole("link", { name: "Minhas turmas" }).click();
  await expect(page.getByRole("heading", { name: "Minhas turmas" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Usuários" })).toHaveCount(0);
});

test("admin abre Usuários e vê a tabela", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Entrar como Admin" }).click();
  await page.getByRole("link", { name: "Usuários" }).click();
  await expect(page.getByRole("heading", { name: "Usuários" })).toBeVisible();
  await expect(page.getByRole("table")).toBeVisible();
  await expect(page.getByRole("cell", { name: "admin@demo.portal" })).toBeVisible();
});

test("aluno em /admin/usuarios cai na página de acesso negado", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Entrar como Aluno" }).click();
  await page.getByRole("link", { name: "Minhas turmas" }).click();
  await expect(page.getByRole("heading", { name: "Minhas turmas" })).toBeVisible();
  await page.goto("/admin/usuarios");
  await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
});

test("usuário criado pelo admin entra com a senha temporária e é forçado a trocá-la", async ({ page }) => {
  const email = `novo-${Date.now()}@demo.portal`;
  await page.goto("/login");
  await page.getByRole("button", { name: "Entrar como Admin" }).click();
  await page.getByRole("link", { name: "Usuários" }).click();
  await page.getByRole("button", { name: "Novo usuário" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nome").fill("Novo Aluno");
  await dialog.getByLabel("E-mail", { exact: true }).fill(email);
  await dialog.getByRole("combobox", { name: "Papel" }).click();
  await page.getByRole("option", { name: "Aluno" }).click();
  await dialog.getByRole("button", { name: "Criar" }).click();
  const senha = (await dialog.locator("code").innerText()).trim();
  expect(senha.length).toBeGreaterThanOrEqual(8);
  await dialog.getByRole("button", { name: "Concluir" }).click();
  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL(/\/login/);

  await page.getByLabel("E-mail", { exact: true }).fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(senha);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL(/\/trocar-senha/);
  await page.goto("/painel");
  await expect(page).toHaveURL(/\/trocar-senha/);
});
