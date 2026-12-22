import { expect, test, type Page } from "@playwright/test";

// Capturas do README (docs/capturas). Só roda com CAPTURAS=1; o CI publica o resultado como artifact.
test.skip(!process.env.CAPTURAS, "defina CAPTURAS=1 para gerar as capturas");
test.use({ viewport: { width: 1440, height: 900 }, locale: "pt-BR" });

const dir = "capturas";

const entrar = async (page: Page, papel: string) => {
  await page.goto("/login");
  await page.getByRole("button", { name: `Entrar como ${papel}` }).click();
  await expect(page.getByRole("heading", { name: /^Olá/ })).toBeVisible();
  await expect(page.locator("[data-slot=chart] svg").first()).toBeVisible();
};

test("login com botões de demonstração", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Entrar como Aluno" })).toBeVisible();
  await page.screenshot({ path: `${dir}/login.png` });
});

test("painel do professor (claro e escuro)", async ({ page }) => {
  await entrar(page, "Professor");
  await page.screenshot({ path: `${dir}/painel-professor.png` });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.reload();
  await expect(page.locator("[data-slot=chart] svg").first()).toBeVisible();
  await page.screenshot({ path: `${dir}/painel-professor-escuro.png` });
});

test("boletim do aluno", async ({ page }) => {
  await entrar(page, "Aluno");
  await page.getByRole("link", { name: "Boletim" }).click();
  await expect(page.getByRole("heading", { name: "Boletim" })).toBeVisible();
  await page.screenshot({ path: `${dir}/boletim.png` });
});
