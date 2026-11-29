import { defineConfig, devices } from "@playwright/test";

/**
 * Jornadas E2E sobre o build estático (`dist/`, gerado por `pnpm build` ou `pnpm ci:verify`) servido por
 * `astro preview`. A API e o Turnstile são sempre simulados (tests/e2e/fixtures.ts): nenhuma chamada real
 * e nenhum e-mail enviado. O build deve usar PUBLIC_API_URL=https://api.purelifeministriesbrasil.org
 * e PUBLIC_ENABLE_PIX_GATEWAY=false (valores do job `verify`).
 */
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: "http://127.0.0.1:4321",
    trace: "retain-on-failure",
    locale: "pt-BR",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "pnpm exec astro preview --host 127.0.0.1 --port 4321",
    url: "http://127.0.0.1:4321",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
