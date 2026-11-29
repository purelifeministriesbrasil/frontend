import fs from "node:fs";
import path from "node:path";
import { parseHeaders, resolveHeaders } from "./headers-model.mjs";

// Verify that all public routes are generated as 100% static HTML files (§2.4, §21.3)
const distDir = path.resolve(process.cwd(), "dist");
const clientDir = fs.existsSync(path.join(distDir, "client")) ? path.join(distDir, "client") : distDir;

console.log(`[verify-topology] Inspecting build output in: ${clientDir}`);

if (!fs.existsSync(clientDir)) {
  console.error(`[verify-topology] ERROR: Build output directory does not exist: ${clientDir}`);
  process.exit(1);
}

const requiredStaticPages = [
  "index.html",
  "sobre/index.html",
  "conferencia/index.html",
  "editora/index.html",
  "campus/index.html",
  "viagem-eua/index.html",
  "programas/index.html",
  "programas/residencial/index.html",
  "curso/index.html",
  "triagem/index.html",
  "triagem/recebido/index.html",
  "doar/index.html",
  "doar/obrigado/index.html",
  "contato/index.html",
  "perguntas-frequentes/index.html",
  "politica-de-privacidade/index.html",
  "newsletter/confirmar/index.html",
  "newsletter/cancelar/index.html",
  "404.html",
];

const missing = [];

for (const relPath of requiredStaticPages) {
  const fullPath = path.join(clientDir, relPath);
  if (!fs.existsSync(fullPath)) {
    missing.push(relPath);
  }
}

if (missing.length > 0) {
  console.error(`[verify-topology] FAILED: Missing static HTML pages (may have defaulted to SSR):`);
  missing.forEach((p) => console.error(`  - ${p}`));
  process.exit(1);
}

// Cloudflare Pages: _headers deve existir com o CSP já gerado (sem placeholder).
const headersFile = path.join(clientDir, "_headers");
if (!fs.existsSync(headersFile)) {
  console.error("[verify-topology] FAILED: dist/_headers ausente (headers de segurança do Cloudflare Pages).");
  process.exit(1);
}
const headers = fs.readFileSync(headersFile, "utf-8");
if (headers.includes("__CSP__") || !/Content-Security-Policy: default-src 'self'/.test(headers)) {
  console.error("[verify-topology] FAILED: CSP não gerado em dist/_headers. O build deve rodar scripts/generate-csp.mjs.");
  process.exit(1);
}
// script-src e style-src são autorizados por hash; 'unsafe-inline'/'unsafe-eval' anulariam a proteção.
if (/'unsafe-(inline|eval)'/.test(headers)) {
  console.error("[verify-topology] FAILED: CSP contém 'unsafe-inline' ou 'unsafe-eval'.");
  process.exit(1);
}

// Cada header de segurança precisa de exatamente um valor efetivo por rota: o Pages une com vírgula os valores
// repetidos em regras que casam com o mesmo caminho (ex.: Referrer-Policy global + /triagem/*). Veja headers-model.mjs.
const SECURITY_HEADERS = [
  "strict-transport-security",
  "x-content-type-options",
  "x-frame-options",
  "referrer-policy",
  "permissions-policy",
  "cross-origin-opener-policy",
  "content-security-policy",
];
const GLOBAL_REFERRER_POLICY = "strict-origin-when-cross-origin";
const NO_REFERRER_ROUTES = ["/triagem/", "/triagem/recebido/", "/newsletter/confirmar/", "/newsletter/cancelar/"];
const PROBE_ROUTES = [
  "/", "/contato/", "/doar/", "/politica-de-privacidade/", "/404.html",
  "/_astro/app.js", "/fonts/ruda-latin-var.woff2", "/images/logo.webp", "/email/logo.png",
  ...NO_REFERRER_ROUTES,
];
const headerErrors = [];
let headerRules;
try {
  headerRules = parseHeaders(headers);
} catch (error) {
  console.error(`[verify-topology] FAILED: dist/_headers inválido: ${error.message}`);
  process.exit(1);
}
for (const route of PROBE_ROUTES) {
  const { headers: effective, combined } = resolveHeaders(headerRules, route);
  for (const name of SECURITY_HEADERS) {
    if (!effective.get(name)) headerErrors.push(`${route}: ${name} ausente`);
    if (combined.has(name)) headerErrors.push(`${route}: ${name} definido por mais de uma regra (${effective.get(name)})`);
  }
  const expected = NO_REFERRER_ROUTES.includes(route) ? "no-referrer" : GLOBAL_REFERRER_POLICY;
  if (effective.get("referrer-policy") !== expected) {
    headerErrors.push(`${route}: referrer-policy efetivo "${effective.get("referrer-policy")}" (esperado "${expected}")`);
  }
  if (effective.has("access-control-allow-origin")) {
    headerErrors.push(`${route}: access-control-allow-origin presente (${effective.get("access-control-allow-origin")}); o site é estático e não serve recursos cross-origin`);
  }
}if (headerErrors.length > 0) {
  console.error("[verify-topology] FAILED: headers efetivos inconsistentes em dist/_headers:");
  headerErrors.forEach((e) => console.error(`  - ${e}`));
  process.exit(1);
}
console.log(`[verify-topology] SUCCESS: All ${requiredStaticPages.length} required pages were generated as 100% static HTML!`);
