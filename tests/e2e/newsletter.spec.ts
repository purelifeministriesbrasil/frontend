import { expect, reveal, test, type ApiCall } from "./fixtures";

const NEUTRAL = /você receberá uma confirmação em breve/;
const newsletterCalls = (calls: ApiCall[]) => calls.filter((c) => c.path === "/api/forms/newsletter");

test.describe("Newsletter com JavaScript (#40)", () => {
  test("inscreve com Turnstile: envia turnstileToken e mostra a mensagem neutra (double opt-in)", async ({ page, api }) => {
    await page.goto("/");
    await reveal(page, "#nl-email");
    await api.waitForToken(1);
    await page.locator("#nl-email").fill("pessoa@example.com");
    await page.getByRole("button", { name: "Inscrever-se" }).click();

    await expect(page.getByText(NEUTRAL)).toBeVisible();
    const [call] = newsletterCalls(api.calls);
    expect(call?.method).toBe("POST");
    expect(call?.body).toMatchObject({ email: "pessoa@example.com", policyVersion: "2026-12-04" });
    expect(String(call?.body?.turnstileToken)).toMatch(/^e2e-token-1-/);
  });

  test("token expirado: não envia e pede nova verificação", async ({ page, api }) => {
    await page.goto("/");
    await reveal(page, "#nl-email");
    await api.waitForToken(1);
    await page.evaluate(() => window.__tsOpts?.["expired-callback"]());
    await page.locator("#nl-email").fill("pessoa@example.com");
    await page.getByRole("button", { name: "Inscrever-se" }).click();

    await expect(page.getByRole("alert")).toContainText("Aguarde a verificação de segurança");
    expect(newsletterCalls(api.calls)).toHaveLength(0);
  });

  test("token inválido (403): erro recuperável, widget renovado e reenvio com token novo, sem duplicar", async ({ page, api }) => {
    api.respond("/api/forms/newsletter", 403, { error: "turnstile_failed", message: "Verificação de segurança falhou. Tente novamente." });
    await page.goto("/");
    await reveal(page, "#nl-email");
    await api.waitForToken(1);
    await page.locator("#nl-email").fill("pessoa@example.com");
    const submit = page.getByRole("button", { name: "Inscrever-se" });
    await submit.click();

    await expect(page.getByRole("alert")).toContainText("expirou ou falhou");
    await expect(submit).toBeEnabled();
    await api.waitForToken(2);
    expect(await page.evaluate(() => window.__tsResets)).toBe(1);

    api.respond("/api/forms/newsletter", 200, { ok: true });
    await submit.click();
    await expect(page.getByText(NEUTRAL)).toBeVisible();

    const calls = newsletterCalls(api.calls);
    expect(calls).toHaveLength(2);
    expect(calls[0]?.body?.turnstileToken).not.toBe(calls[1]?.body?.turnstileToken);
  });
});

test.describe("Newsletter sem JavaScript (#40)", () => {
  test.use({ javaScriptEnabled: false });

  test("não envia nada: botão desabilitado, aviso e nenhum dado na URL", async ({ page, api }) => {
    await page.goto("/");
    await expect(page.getByText(/Ative o JavaScript para se inscrever/)).toBeVisible();
    const submit = page.getByRole("button", { name: "Inscrever-se" });
    await expect(submit).toBeDisabled();

    const email = page.locator("#nl-email");
    await email.fill("pessoa@example.com");
    await email.press("Enter");

    await expect(page).toHaveURL("http://127.0.0.1:4321/");
    expect(api.calls).toHaveLength(0);
  });
});
