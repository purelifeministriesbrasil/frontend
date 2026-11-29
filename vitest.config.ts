import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const fromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/**
 * Testes de unidade/componente (jsdom). O JSX segue o tsconfig (jsxImportSource: preact). Os componentes .tsx usam a API do React servida pelo preact/compat,
 * como em astro.config.mjs; as variáveis PUBLIC_* são fixas (valores de teste) para não herdar o .env local.
 */
export default defineConfig({
  resolve: {
    alias: [
      { find: /^@\//, replacement: fromRoot("./src/") },
      { find: /^react\/jsx-runtime$/, replacement: "preact/jsx-runtime" },
      { find: /^react-dom(\/.*)?$/, replacement: "preact/compat" },
      { find: /^react$/, replacement: "preact/compat" },
    ],
  },
  test: {
    environment: "jsdom",
    include: ["tests/unit/**/*.test.{ts,tsx}"],
    setupFiles: ["tests/unit/setup.ts"],
    restoreMocks: true,
    unstubGlobals: true,
    env: {
      PUBLIC_SITE_ORIGIN: "https://purelifeministriesbrasil.org",
      PUBLIC_API_URL: "https://api.test.invalid",
      PUBLIC_TURNSTILE_SITE_KEY: "1x00000000000000000000AA",
      PUBLIC_ENABLE_PIX_GATEWAY: "false",
    },
    coverage: {
      provider: "v8",
      reporter: ["text-summary", "text"],
      // Foco nos fluxos críticos: formulários, helpers de API/assuntos e verificações de headers/Actions.
      include: [
        "src/components/forms/**",
        "src/components/donations/ManualPixDonation.tsx",
        "src/lib/api.ts",
        "src/lib/contact-subjects.ts",
        "scripts/headers-model.mjs",
        "scripts/verify-actions-pinned.mjs",
      ],
    },
  },
});
