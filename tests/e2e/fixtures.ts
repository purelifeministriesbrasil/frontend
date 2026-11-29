import { expect, test as base, type Page } from "@playwright/test";

/** Origem da API usada no build do CI (PUBLIC_API_URL). Todas as chamadas a ela são interceptadas. */
export const API = "https://api.purelifeministriesbrasil.org";

declare global {
  interface Window {
    __tsOpts?: { "expired-callback": () => void; "error-callback": () => void };
    __tsIssued?: number;
    __tsResets?: number;
  }
}

/** Substitui api.js do Turnstile: emite um token fictício por render/reset, sem contatar a Cloudflare. */
const TURNSTILE_STUB = `(function () {
  window.__tsIssued = 0; window.__tsResets = 0;
  function issue(o) { setTimeout(function () { window.__tsIssued += 1; o.callback('e2e-token-' + window.__tsIssued + '-0123456789'); }, 20); }
  window.turnstile = {
    render: function (_el, o) { window.__tsOpts = o; issue(o); return 'e2e-widget'; },
    reset: function () { window.__tsResets += 1; issue(window.__tsOpts); },
    remove: function () {}
  };
})();`;

export interface ApiCall {
  method: string;
  path: string;
  headers: Record<string, string>;
  body: Record<string, unknown> | null;
}

export interface MockApi {
  calls: ApiCall[];
  /** Define a próxima resposta (e as seguintes) de um caminho da API. */
  respond(path: string, status: number, body: unknown): void;
  /** Espera o Turnstile simulado ter emitido ao menos `n` tokens. */
  waitForToken(n?: number): Promise<void>;
}

const DEFAULTS: Record<string, unknown> = {
  "/api/forms/newsletter": { ok: true, message: "Se o endereço informado puder receber mensagens, você receberá uma confirmação em breve." },
  "/api/forms/contato": { ok: true, referenceCode: "CONT-E2E-0001" },
  "/api/forms/triagem": { ok: true, referenceCode: "PLM-E2E-0001" },
};

export const test = base.extend<{ api: MockApi }>({
  api: async ({ page }, use) => {
    const calls: ApiCall[] = [];
    const overrides = new Map<string, { status: number; body: unknown }>();
    const cors = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "*",
      "access-control-allow-methods": "POST, OPTIONS",
    };

    // Hermético: qualquer origem externa não simulada é bloqueada (miniaturas do YouTube, fontes, etc.).
    await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
    await page.route("**/turnstile/v0/api.js*", (route) =>
      route.fulfill({ status: 200, contentType: "text/javascript", body: TURNSTILE_STUB })
    );
    await page.route(`${API}/**`, async (route) => {
      const request = route.request();
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
      const path = new URL(request.url()).pathname;
      let body: Record<string, unknown> | null = null;
      try {
        body = request.postDataJSON() as Record<string, unknown>;
      } catch {
        body = null;
      }
      calls.push({ method: request.method(), path, headers: request.headers(), body });
      const override = overrides.get(path);
      return route.fulfill({
        status: override?.status ?? 200,
        headers: { ...cors, "content-type": "application/json" },
        body: JSON.stringify(override ? override.body : (DEFAULTS[path] ?? { ok: true })),
      });
    });

    await use({
      calls,
      respond: (path, status, body) => void overrides.set(path, { status, body }),
      waitForToken: (n = 1) => page.waitForFunction((min) => (window.__tsIssued ?? 0) >= min, n).then(() => undefined),
    });
  },
});

export { expect };

/** Rola até o elemento: as ilhas usam `client:visible` e só hidratam quando entram na viewport. */
export async function reveal(page: Page, selector: string) {
  const target = page.locator(selector).first();
  await target.scrollIntoViewIfNeeded();
  return target;
}
