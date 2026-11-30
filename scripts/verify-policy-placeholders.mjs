#!/usr/bin/env node
/**
 * Falha se o build ainda contiver marcadores "[PREENCHER" (dados do ministério ou validação jurídica pendentes).
 * Roda no job de deploy: impede publicar a Política de Privacidade com campos em branco.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const dist = resolve(process.argv[2] ?? "dist");
const MARKER = "[PREENCHER";
const hits = [];

function walk(dir) {
  // Dirent do readdir evita o stat separado (e a janela de corrida entre verificar e ler o arquivo).
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.isFile() && entry.name.endsWith(".html") && readFileSync(full, "utf8").includes(MARKER)) hits.push(full);
  }
}

walk(dist);
if (hits.length > 0) {
  console.error(`[verify-policy-placeholders] FALHA: marcador "${MARKER}" encontrado em:`);
  for (const f of hits) console.error(`  - ${f}`);
  console.error("Preencha os campos pendentes (ver comentário em src/pages/politica-de-privacidade.astro).");
  process.exit(1);
}
console.log("[verify-policy-placeholders] OK: nenhum marcador pendente.");
