import { readFileSync } from "node:fs";
import { resolveContactSubject } from "../../src/lib/contact-subjects";
import { expect, reveal, test } from "./fixtures";

const subject = (page: import("@playwright/test").Page) => page.locator("#contact-subject");

test.describe("Contato: ?assunto= (#43)", () => {
  const cases: [string, string][] = [
    ["?assunto=Conferencia", "Conferência"],
    ["?assunto=Editora", "Editora"],
    ["?assunto=Campus", "Visita ao Campus"],
    ["?assunto=Reuni%C3%A3o+Pastoral", "Visita ao Campus"],
    ["?assunto=Dia+de+Imers%C3%A3o", "Visita ao Campus"],
    ["", "Geral"],
    ["?assunto=desconhecido", "Geral"],
  ];
  for (const [search, expected] of cases) {
    test(`/contato/${search} → ${expected}`, async ({ page }) => {
      await page.goto(`/contato/${search}`);
      await reveal(page, "#contact-subject");
      await expect(subject(page)).toHaveValue(expected);
    });
  }

  test("todo link interno com ?assunto= (páginas e redirects) seleciona uma opção específica", async ({ page }) => {
    test.setTimeout(120_000); // percorre todos os links; sob carga paralela pode passar do limite padrão de 30 s
    const hrefs = new Set<string>();
    for (const path of ["/", "/conferencia/", "/editora/", "/campus/", "/sobre/", "/programas/"]) {
      await page.goto(path);
      const found = await page.locator('a[href^="/contato/?assunto="]').evaluateAll((els) => els.map((e) => e.getAttribute("href") ?? ""));
      found.forEach((h) => hrefs.add(h));
    }
    for (const line of readFileSync("public/_redirects", "utf8").split(/\r?\n/)) {
      const target = line.trim().split(/\s+/)[1];
      if (target?.startsWith("/contato/?assunto=")) hrefs.add(target);
    }
    expect(hrefs.size).toBeGreaterThanOrEqual(5);

    for (const href of hrefs) {
      const raw = new URL(href, "http://x").searchParams.get("assunto");
      const expected = resolveContactSubject(raw);
      expect(expected, `${href} deve mapear para um assunto específico`).not.toBe("Geral");
      await page.goto(href);
      await reveal(page, "#contact-subject");
      await expect(subject(page), href).toHaveValue(expected);
    }
  });
});

test.describe("Contato: envio", () => {
  test("envia o assunto da URL com Turnstile e chave de idempotência; sem token não envia", async ({ page, api }) => {
    await page.goto("/contato/?assunto=Editora");
    await reveal(page, "#contact-fullname");
    await api.waitForToken(1);

    await page.locator("#contact-fullname").fill("Pessoa de Teste");
    await page.locator("#contact-email").fill("pessoa@example.com");
    await page.locator("#contact-message").fill("Mensagem de teste com tamanho suficiente.");
    await page.getByRole("checkbox").check({ force: true });
    await page.getByRole("button", { name: /Enviar/ }).last().click();

    await expect(page.getByText("Mensagem Enviada")).toBeVisible();
    const [call] = api.calls.filter((c) => c.path === "/api/forms/contato");
    expect(call?.body).toMatchObject({ subject: "Editora", email: "pessoa@example.com" });
    expect(String(call?.body?.turnstileToken)).toMatch(/^e2e-token-/);
    expect(call?.headers["idempotency-key"]).toMatch(/^[0-9a-f-]{36}$/);
  });
});
