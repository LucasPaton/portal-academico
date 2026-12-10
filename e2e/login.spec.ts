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
