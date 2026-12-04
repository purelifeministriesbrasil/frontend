import type { Page } from "@playwright/test";
import { expect, reveal, test } from "./fixtures";

async function openTriage(page: Page) {
  await page.goto("/triagem/");
  await reveal(page, "main");
  // O clique só tem efeito depois da hidratação da ilha: repete até o formulário aparecer.
  await expect(async () => {
    await page.getByRole("button", { name: /Sim, tenho 18 anos/ }).click();
    await expect(page.locator("#triage-fullname")).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 30000 });
  await page.locator("#triage-fullname").fill("Pessoa de Teste");
  await page.locator("#triage-email").fill("pessoa@example.com");
}


/** Marca o consentimento; repete o clique até o estado mudar (o componente só responde após a hidratação). */
async function consent(page: Page) {
  await expect(async () => {
    await page.getByRole("checkbox").click({ force: true });
    await expect(page.getByRole("checkbox")).toBeChecked({ timeout: 1000 });
  }).toPass({ timeout: 15000 });
}

const submit = (page: Page) => page.locator("form").getByRole("button", { name: /Enviar|Solicitar|Concluir/i }).last();

test.describe("Triagem: canal × telefone (#44)", () => {
  test("WhatsApp (padrão) sem telefone é recusado com explicação e nada é enviado", async ({ page, api }) => {
    await openTriage(page);
    await api.waitForToken(1);
    await consent(page);
    await submit(page).click();

    await expect(page.locator("#triage-error-phone")).toContainText("Informe um telefone");
    await expect(page.locator("#triage-hint-phone")).toContainText("Necessário");
    expect(api.calls.filter((c) => c.path === "/api/forms/triagem")).toHaveLength(0);
  });

  test("canal e-mail funciona sem telefone e mostra o código de referência", async ({ page, api }) => {
    await openTriage(page);
    await api.waitForToken(1);
    await page.locator("#triage-channel").selectOption("email");
    await expect(page.getByText("Telefone / WhatsApp (opcional)")).toBeVisible();
    await consent(page);
    await submit(page).click();

    await expect(page.getByText("PLM-E2E-0001")).toBeVisible();
    const [call] = api.calls.filter((c) => c.path === "/api/forms/triagem");
    expect(call?.body).toMatchObject({ contactChannel: "email", isAdult: true });
    expect(call?.body).not.toHaveProperty("phone");
    expect(String(call?.body?.turnstileToken)).toMatch(/^e2e-token-/);
  });

  test("WhatsApp com telefone válido é enviado", async ({ page, api }) => {
    await openTriage(page);
    await api.waitForToken(1);
    await page.locator("#triage-phone").fill("(61) 99999-8888");
    await consent(page);
    await submit(page).click();

    await expect(page.getByText("PLM-E2E-0001")).toBeVisible();
    const [call] = api.calls.filter((c) => c.path === "/api/forms/triagem");
    expect(call?.body).toMatchObject({ contactChannel: "whatsapp", phone: "61999998888" });
  });
});
