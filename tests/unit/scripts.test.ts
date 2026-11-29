import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseHeaders, resolveHeaders } from "../../scripts/headers-model.mjs";
import { checkWorkflowsDir, findUnpinnedActions } from "../../scripts/verify-actions-pinned.mjs";

const SECURITY = [
  "strict-transport-security",
  "x-content-type-options",
  "x-frame-options",
  "referrer-policy",
  "permissions-policy",
  "cross-origin-opener-policy",
  "content-security-policy",
];

describe("public/_headers: headers efetivos por rota (#50)", () => {
  const rules = parseHeaders(readFileSync("public/_headers", "utf8"));
  const routes = ["/", "/contato/", "/doar/", "/triagem/", "/triagem/recebido/", "/newsletter/confirmar/", "/newsletter/cancelar/"];

  it.each(routes)("%s tem todos os headers de segurança, cada um com um único valor, e sem CORS aberto", (route) => {
    const { headers, combined } = resolveHeaders(rules, route);
    for (const name of SECURITY) expect(headers.get(name), `${route} ${name}`).toBeTruthy();
    expect([...combined]).toEqual([]);
    expect(headers.has("access-control-allow-origin")).toBe(false);
  });

  it("/triagem/ e /newsletter/ usam uma única Referrer-Policy: no-referrer; as demais mantêm a global", () => {
    for (const route of ["/triagem/", "/triagem/recebido/", "/newsletter/confirmar/"]) {
      expect(resolveHeaders(rules, route).headers.get("referrer-policy")).toBe("no-referrer");
    }
    for (const route of ["/", "/contato/", "/doar/"]) {
      expect(resolveHeaders(rules, route).headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
    }
  });

  it("páginas de triagem e newsletter não são cacheáveis", () => {
    expect(resolveHeaders(rules, "/triagem/").headers.get("cache-control")).toMatch(/no-store/);
    expect(resolveHeaders(rules, "/newsletter/confirmar/").headers.get("cache-control")).toBe("no-store");
  });

  it("regressão: sem o detach, Referrer-Policy seria combinada com vírgula (comportamento do Pages)", () => {
    const broken = parseHeaders("/*\n  Referrer-Policy: strict-origin-when-cross-origin\n\n/triagem/*\n  Referrer-Policy: no-referrer\n");
    const { headers, combined } = resolveHeaders(broken, "/triagem/");
    expect(headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin, no-referrer");
    expect(combined.has("referrer-policy")).toBe(true);
  });
});

describe("verify-actions-pinned (#49)", () => {
  const SHA = "3d3c42e5aac5ba805825da76410c181273ba90b1";

  it("aceita SHA completo com comentário de versão e ignora actions locais", () => {
    const yml = `steps:\n  - uses: actions/checkout@${SHA} # v7.0.1\n  - uses: ./.github/actions/local\n`;
    expect(findUnpinnedActions("ci.yml", yml)).toEqual([]);
  });

  it.each(["actions/checkout@v7", "actions/checkout@main", "actions/checkout@3d3c42e", `actions/checkout@${SHA.toUpperCase()}`])(
    "recusa referência mutável ou curta: %s",
    (target) => {
      const problems = findUnpinnedActions("ci.yml", `  - uses: ${target} # v7.0.1\n`);
      expect(problems).toHaveLength(1);
      expect(problems[0]).toMatch(/ci\.yml:1/);
    }
  );

  it("exige o comentário com a versão", () => {
    expect(findUnpinnedActions("ci.yml", `  - uses: actions/checkout@${SHA}\n`)).toHaveLength(1);
    expect(findUnpinnedActions("ci.yml", `  - uses: actions/checkout@${SHA} # trusted\n`)).toHaveLength(1);
  });

  it("os workflows reais do repositório estão todos fixados", () => {
    expect(checkWorkflowsDir(".github/workflows")).toEqual([]);
  });
});
