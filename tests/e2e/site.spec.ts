import { readFileSync } from "node:fs";
import { expect, reveal, test } from "./fixtures";
import { parseHeaders, resolveHeaders } from "../../scripts/headers-model.mjs";

const PAGES = [
  "/", "/sobre/", "/conferencia/", "/editora/", "/campus/", "/viagem-eua/", "/programas/", "/programas/residencial/",
  "/curso/", "/triagem/", "/triagem/recebido/", "/doar/", "/doar/obrigado/", "/contato/", "/perguntas-frequentes/",
  "/politica-de-privacidade/", "/newsletter/confirmar/", "/newsletter/cancelar/",
];

test.describe("Rotas principais", () => {
  for (const path of PAGES) {
    test(`${path} responde 200, sem erro de script e com um único h1`, async ({ page, api }) => {
      void api;
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expect(page.locator("h1")).toHaveCount(1);
      expect(errors).toEqual([]);
    });
  }

  test("página inexistente usa a 404 do site", async ({ page }) => {
    const response = await page.goto("/nao-existe-xyz/");
    expect(response?.status()).toBe(404);
  });
});

test.describe("Doação manual via PIX (gateway desligado)", () => {
  test("renderiza a chave e o recebedor, sem formulário nem chamada à API", async ({ page, api }) => {
    await page.goto("/doar/");
    await reveal(page, "h2");
    await expect(page.getByRole("heading", { name: "Doação Direta via Chave PIX" })).toBeVisible();
    await expect(page.getByText("97.548.932/0001-05")).toBeVisible();
    await expect(page.locator("form")).toHaveCount(0);
    expect(api.calls).toHaveLength(0);
  });
});

test.describe("Home: conteúdo institucional", () => {
  test("não exibe a foto do pastor e mostra uma foto do Campus em Quem Somos", async ({ page }) => {
    await page.goto("/");
    const about = page.locator("#sobre img").first();
    await expect(about).toHaveAttribute("alt", /campus/i);
    await expect(page.locator("#sobre img")).not.toHaveAttribute("alt", /Paulo|pastor|microfone/i);
    // O fundo decorativo da Conferência também deixou de usar o rosto do pastor.
    const sources = await page.locator("#conferencia img").evaluateAll((els) => els.map((e) => e.getAttribute("src") ?? ""));
    expect(sources.join(" ")).not.toMatch(/conference\.|about\./);
  });

  test("os 4 vídeos do Airton aparecem primeiro na mídia, o 1º em destaque, abrindo no YouTube", async ({ page }) => {
    await page.goto("/");
    const ids = ["oQRXKv8y8Hc", "qIAT1OX5tiA", "UkQLuEACe9w", "NwyFfYbBDt0"];
    const hrefs = await page.locator("#midias a.media-card").evaluateAll((els) => els.map((e) => e.getAttribute("href") ?? ""));
    expect(hrefs.slice(0, 4)).toEqual(ids.map((id) => `https://www.youtube.com/watch?v=${id}`));
    const first = page.locator("#midias a.media-card").first();
    await expect(first).toHaveAttribute("target", "_blank");
    await expect(first).toHaveAttribute("rel", /noopener/);
    await expect(first).toContainText("Airton Williams");
  });
});

test.describe("Home: acessibilidade (#45)", () => {
  test("numerais decorativos 01–06 ficam fora da árvore de acessibilidade", async ({ page }) => {
    await page.goto("/");
    const numerals = page.locator(".step-number");
    await expect(numerals).toHaveCount(6);
    const hidden = await numerals.evaluateAll((els) => els.map((e) => e.getAttribute("aria-hidden")));
    expect(hidden).toEqual(Array(6).fill("true"));
  });

  test("rótulos do campus têm contraste ≥ 4,5:1 e opacidade total (normal e hover)", async ({ page }) => {
    await page.goto("/");
    const pill = page.locator(".campus-pill").first();
    await pill.scrollIntoViewIfNeeded();

    const measure = () =>
      pill.evaluate((el) => {
        const label = el.querySelectorAll("span")[1] as HTMLElement;
        const parse = (c: string) => (c.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
        const lin = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
        const lum = ([r, g, b]: number[]) => 0.2126 * lin(r!) + 0.7152 * lin(g!) + 0.0722 * lin(b!);
        const fg = lum(parse(getComputedStyle(label).color));
        const bg = lum(parse(getComputedStyle(el).backgroundColor));
        const [hi, lo] = fg > bg ? [fg, bg] : [bg, fg];
        return { ratio: (hi + 0.05) / (lo + 0.05), opacity: getComputedStyle(label).opacity };
      });

    const normal = await measure();
    expect(normal.opacity).toBe("1");
    expect(normal.ratio).toBeGreaterThanOrEqual(4.5);

    await pill.hover();
    // Espera as animações CSS da pílula terminarem (sem pausa fixa).
    await expect
      .poll(() => pill.evaluate((el) => el.getAnimations({ subtree: true }).length), { timeout: 5_000 })
      .toBe(0);
    const hover = await measure();
    expect(hover.opacity).toBe("1");
    expect(hover.ratio).toBeGreaterThanOrEqual(4.5);
  });

  test("vídeos de /sobre/ e /conferencia/ anunciam abertura em nova aba e não duplicam o título na miniatura", async ({
    page,
  }) => {
    for (const path of ["/sobre/", "/conferencia/"]) {
      await page.goto(path);
      const cards = page.locator('a[target="_blank"]:has(img[src*="img.youtube.com"])');
      expect(await cards.count()).toBeGreaterThan(0);
      for (const card of await cards.all()) {
        await expect(card).toHaveAccessibleName(/abre em nova aba/);
        await expect(card.locator("img")).toHaveAttribute("alt", "");
      }
    }
  });
});

test.describe("dist/_headers: CSP e headers efetivos (#50)", () => {
  const text = readFileSync("dist/_headers", "utf8");
  const rules = parseHeaders(text);

  test("CSP sem unsafe-inline/unsafe-eval, com Turnstile e a origem da API", () => {
    const csp = resolveHeaders(rules, "/").headers.get("content-security-policy") as string;
    expect(csp).not.toMatch(/'unsafe-(inline|eval)'/);
    expect(csp).toMatch(/script-src[^;]*https:\/\/challenges\.cloudflare\.com/);
    expect(csp).toMatch(/frame-src[^;]*https:\/\/challenges\.cloudflare\.com/);
    expect(csp).toMatch(/connect-src[^;]*https:\/\/api\.purelifeministriesbrasil\.org/);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain("__CSP__");
  });

  test("Referrer-Policy única por rota e sem CORS aberto", () => {
    for (const [route, expected] of [
      ["/", "strict-origin-when-cross-origin"],
      ["/triagem/", "no-referrer"],
      ["/newsletter/confirmar/", "no-referrer"],
    ] as const) {
      const { headers, combined } = resolveHeaders(rules, route);
      expect(headers.get("referrer-policy")).toBe(expected);
      expect([...combined]).toEqual([]);
      expect(headers.has("access-control-allow-origin")).toBe(false);
    }
  });
});

test.describe("Rotas técnicas e SEO", () => {
  test("robots.txt libera as páginas públicas e aponta para o sitemap", async ({ request }) => {
    const res = await request.get("/robots.txt");
    expect(res.status()).toBe(200);
    const body = await res.text();
    expect(body).toContain("Sitemap: https://purelifeministriesbrasil.org/sitemap-index.xml");
    expect(body).not.toMatch(/Disallow: \/triagem/);
    expect(body).not.toMatch(/Disallow: \/doar\/obrigado/);
  });

  test("páginas transacionais são noindex e fora do sitemap", async ({ page, request }) => {
    for (const path of ["/triagem/", "/newsletter/confirmar/"]) {
      await page.goto(path);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    }
    const sitemap = await (await request.get("/sitemap-index.xml")).text();
    expect(sitemap).not.toMatch(/\/triagem|\/newsletter/);
  });

  test("a política mostra a versão vigente e o CNPJ da entidade", async ({ page }) => {
    await page.goto("/politica-de-privacidade/");
    const text = await page.locator("main").innerText();
    expect(text).toContain("2026-12-11");
    expect(text).toContain("46.791.468/0001-42");
    expect(text).not.toMatch(/PREENCHER|TODO|XXX/);
  });
});

test.describe("Página de confirmação da newsletter (#41/#40)", () => {
  test("confirma com o token do fragmento e não o deixa na URL", async ({ page, api }) => {
    await page.goto("/newsletter/confirmar/#token=" + "a".repeat(43));
    await expect(page.locator("#newsletter-confirm-status")).toContainText("Inscrição confirmada");
    expect(page.url()).not.toContain("token=");
    expect(api.calls.filter((c) => c.path === "/api/forms/newsletter/confirm")).toHaveLength(1);
  });

  test("link expirado (410) informa e não oferece nova tentativa", async ({ page, api }) => {
    api.respond("/api/forms/newsletter/confirm", 410, { error: "token_expired" });
    await page.goto("/newsletter/confirmar/#token=" + "b".repeat(43));
    await expect(page.locator("#newsletter-confirm-status")).toContainText("expirou ou já foi utilizado");
    await expect(page.locator("#newsletter-confirm-retry")).toBeHidden();
  });

  test("falha transitória (429) oferece nova tentativa com o mesmo link", async ({ page, api }) => {
    api.respond("/api/forms/newsletter/confirm", 429, { error: "rate_limited" });
    await page.goto("/newsletter/confirmar/#token=" + "c".repeat(43));
    await expect(page.locator("#newsletter-confirm-status")).toContainText("Muitas tentativas");
    await expect(page.locator("#newsletter-confirm-retry")).toBeVisible();
    api.respond("/api/forms/newsletter/confirm", 200, { ok: true });
    await page.locator("#newsletter-confirm-retry").click();
    await expect(page.locator("#newsletter-confirm-status")).toContainText("Inscrição confirmada");
    expect(api.calls.filter((c) => c.path === "/api/forms/newsletter/confirm")).toHaveLength(2);
  });
});

test.describe("Home: cartões de destaque e responsividade", () => {
  test("cartão de doação leva a /doar/ com a chave Pix", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator('a[href="/doar/"]').first()).toBeVisible();
  });

  test("não há rolagem horizontal em 390 px", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "pt-BR" });
    const page = await context.newPage();
    await page.goto("http://127.0.0.1:4321/");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await context.close();
  });
});