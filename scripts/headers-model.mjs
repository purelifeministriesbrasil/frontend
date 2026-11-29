// Modelo do arquivo `_headers` do Cloudflare Pages, usado só para verificação (sem I/O).
//
// Semântica reproduzida de cloudflare/workers-sdk (`attachCustomHeaders`, asset-worker):
//  - regras que casam com o caminho são aplicadas na ordem do arquivo;
//  - em cada regra, `! Nome` remove o header (inclusive o padrão do Pages) ANTES dos `Nome: valor` da mesma regra;
//  - o primeiro `Nome: valor` sobrescreve o header padrão; os seguintes, em regras posteriores, são ANEXADOS
//    ao mesmo header, unidos por vírgula (é daí que vem um `Referrer-Policy` duplicado);
//  - `*` casa com qualquer sequência de caracteres e o padrão é ancorado no caminho inteiro.

/** Headers que o Pages adiciona a todo asset quando o `_headers` não os remove ou sobrescreve. */
export const PAGES_DEFAULT_HEADERS = Object.freeze({
  "access-control-allow-origin": "*",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-content-type-options": "nosniff",
});

/** @param {string} text conteúdo de `_headers` @returns {{ pattern: string, set: [string, string][], unset: string[] }[]} */
export function parseHeaders(text) {
  const rules = [];
  let current = null;
  for (const raw of text.split(/\r?\n/)) {
    if (raw.trim() === "" || raw.trimStart().startsWith("#")) continue;
    if (!/^\s/.test(raw)) {
      current = { pattern: raw.trim(), set: [], unset: [] };
      rules.push(current);
      continue;
    }
    if (!current) throw new Error(`Header sem regra de caminho: "${raw.trim()}"`);
    const line = raw.trim();
    if (line.startsWith("!")) {
      current.unset.push(line.slice(1).trim().toLowerCase());
      continue;
    }
    const colon = line.indexOf(":");
    if (colon === -1) throw new Error(`Linha de header inválida: "${line}"`);
    current.set.push([line.slice(0, colon).trim().toLowerCase(), line.slice(colon + 1).trim()]);
  }
  return rules;
}

const escapeRegex = (s) => s.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");
const matches = (pattern, pathname) => new RegExp(`^${pattern.split("*").map(escapeRegex).join(".*")}$`).test(pathname);

/**
 * Headers efetivos de `pathname`, partindo dos padrões do Pages.
 * `combined` lista os headers cujo valor foi composto por mais de uma regra (valores unidos por vírgula).
 * @returns {{ headers: Map<string, string>, combined: Set<string> }}
 */
export function resolveHeaders(rules, pathname) {
  const headers = new Map(Object.entries(PAGES_DEFAULT_HEADERS));
  const touched = new Set();
  const combined = new Set();
  for (const rule of rules) {
    if (!matches(rule.pattern, pathname)) continue;
    for (const name of rule.unset) headers.delete(name);
    for (const [name, value] of rule.set) {
      if (touched.has(name) && headers.has(name)) {
        headers.set(name, `${headers.get(name)}, ${value}`);
        combined.add(name);
      } else {
        headers.set(name, value);
      }
      touched.add(name);
    }
  }
  return { headers, combined };
}
