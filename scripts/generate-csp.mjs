// scripts/generate-csp.mjs — gera a Content-Security-Policy de produção após `astro build`.
// O Astro injeta scripts inline (hidratação das ilhas React e scripts pequenos). Em vez de
// liberar 'unsafe-inline', calculamos o SHA-256 de cada script inline e o listamos em script-src.
// Falha o build se encontrar handlers inline (onclick=...), que não podem ser autorizados por hash.
import { createHash } from "node:crypto";
import { closeSync, existsSync, ftruncateSync, openSync, readdirSync, readFileSync, statSync, writeSync } from "node:fs";
import { join } from "node:path";

const distDir = join(process.cwd(), "dist");
const headersPath = join(distDir, "_headers");
// Modelo versionado: reler daqui (e não de dist/) torna o script idempotente após o build.
const headersTemplatePath = join(process.cwd(), "public", "_headers");

function readDotEnv() {
  const envPath = join(process.cwd(), ".env");
  if (!existsSync(envPath)) return {};
  return Object.fromEntries(
    readFileSync(envPath, "utf-8")
      .split(/\r?\n/)
      .map((line) => /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line))
      .filter(Boolean)
      .map((m) => [m[1], m[2].replace(/^["']|["']$/g, "")])
  );
}

function htmlFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return htmlFiles(full);
    return name.endsWith(".html") ? [full] : [];
  });
}

// Abre dist/_headers uma única vez (r+ falha se não existir) e grava pelo mesmo descritor no fim:
// sem janela entre "verificar se existe" e "gravar" (CodeQL js/file-system-race).
let headersFd;
try {
  headersFd = openSync(headersPath, "r+");
} catch {
  console.error("[generate-csp] dist/_headers não encontrado. Rode `astro build` antes.");
  process.exit(1);
}

const fromEnv = process.env.PUBLIC_API_URL;
const apiUrl = (fromEnv ?? readDotEnv().PUBLIC_API_URL ?? "").trim();
// Informa de onde veio o valor: um build local sem a variável herda o .env (que pode ser o de produção).
console.log(`[generate-csp] PUBLIC_API_URL lida de: ${fromEnv !== undefined ? "ambiente" : apiUrl ? ".env" : "nenhuma (mesma origem)"}`);
let apiOrigin = "";
if (apiUrl) {
  try {
    apiOrigin = new URL(apiUrl).origin;
  } catch {
    console.error(`[generate-csp] PUBLIC_API_URL inválida: ${apiUrl}`);
    process.exit(1);
  }
}

const INLINE_SCRIPT = /<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/gi;
const INLINE_STYLE = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
const INLINE_HANDLER = /<[^>]+\son[a-z]+\s*=/i;

const sha256 = (body) => `'sha256-${createHash("sha256").update(body, "utf8").digest("base64")}'`;
const hashes = new Set();
// Blocos <style> inline do HTML gerado (ex.: o estilo das ilhas que o Astro injeta) são autorizados
// por hash, como os scripts: style-src fica sem 'unsafe-inline'. Atributos style="" continuam
// proibidos (verify-no-inline-style.mjs) e alterações via CSSOM (element.style.x = ...) não são afetadas.
const styleHashes = new Set();
const offenders = [];

for (const file of htmlFiles(distDir)) {
  const html = readFileSync(file, "utf-8");
  if (INLINE_HANDLER.test(html)) offenders.push(file);
  for (const [, attrs, body] of html.matchAll(INLINE_SCRIPT)) {
    // JSON-LD é dado, não é executado: CSP não se aplica.
    if (/type\s*=\s*["']application\/ld\+json["']/i.test(attrs)) continue;
    if (body.length === 0) continue;
    hashes.add(sha256(body));
  }
  for (const [, body] of html.matchAll(INLINE_STYLE)) {
    if (body.length > 0) styleHashes.add(sha256(body));
  }
}

if (offenders.length > 0) {
  console.error(`[generate-csp] Handlers inline encontrados (proibidos pelo CSP):\n${offenders.join("\n")}`);
  process.exit(1);
}

const TURNSTILE = "https://challenges.cloudflare.com";
const directives = [
  "default-src 'self'",
  `script-src 'self' ${[...hashes].sort().join(" ")} ${TURNSTILE}`.replace(/\s+/g, " "),
  `style-src 'self' ${[...styleHashes].sort().join(" ")}`.trim(),
  "img-src 'self' data: https://img.youtube.com",
  "font-src 'self'",
  `connect-src 'self' ${apiOrigin}`.trim(),
  `frame-src ${TURNSTILE}`,
  `form-action 'self' ${apiOrigin}`.trim(),
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'",
  "upgrade-insecure-requests",
];
const csp = directives.join("; ");

const template = readFileSync(headersTemplatePath, "utf-8");
const CSP_LINE = /^(\s*Content-Security-Policy:\s*)__CSP__[ \t]*$/gm;
const occurrences = template.match(CSP_LINE)?.length ?? 0;
if (occurrences !== 1) {
  console.error(`[generate-csp] Esperada exatamente 1 linha "Content-Security-Policy: __CSP__" em public/_headers (encontradas: ${occurrences}).`);
  process.exit(1);
}
const output = Buffer.from(template.replace(CSP_LINE, (_line, prefix) => `${prefix}${csp}`), "utf8");
ftruncateSync(headersFd, 0);
writeSync(headersFd, output, 0, output.length, 0);
closeSync(headersFd);

console.log(
  `[generate-csp] CSP gerado com ${hashes.size} hash(es) de script e ${styleHashes.size} de style inline; API: ${apiOrigin || "(mesma origem)"}.`
);
