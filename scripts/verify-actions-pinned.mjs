// scripts/verify-actions-pinned.mjs — toda GitHub Action externa deve estar fixada por SHA de commit completo
// (40 hex), com comentário da versão correspondente: `uses: owner/repo@<sha> # vX.Y.Z`.
// Tags como `@v7` são mutáveis: quem controla o repositório da action pode movê-las para outro código.
// Actions locais (`./…`) e imagens `docker://` ficam fora da regra. Sem dependências externas.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const USES = /^\s*(?:-\s+)?uses:\s*(\S+?)(?:\s+#\s*(.*))?\s*$/;
const FULL_SHA = /^[0-9a-f]{40}$/;
const VERSION_COMMENT = /^v?\d+(?:\.\d+){0,2}(?:[-+.\w]*)?(?:\s|$)/;

/** Problemas de fixação em um workflow. @returns {string[]} mensagens `arquivo:linha: …` */
export function findUnpinnedActions(fileName, text) {
  const problems = [];
  text.split(/\r?\n/).forEach((line, index) => {
    const match = USES.exec(line);
    if (!match) return;
    const [, target, comment] = match;
    if (target.startsWith("./") || target.startsWith("docker://")) return;
    const at = target.lastIndexOf("@");
    const ref = at === -1 ? "" : target.slice(at + 1);
    const where = `${fileName}:${index + 1}`;
    if (!FULL_SHA.test(ref)) {
      problems.push(`${where}: "${target}" não está fixada por SHA de 40 caracteres.`);
    } else if (!comment || !VERSION_COMMENT.test(comment.trim())) {
      problems.push(`${where}: "${target}" precisa do comentário da versão (ex.: "# v1.2.3").`);
    }
  });
  return problems;
}

export function checkWorkflowsDir(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => /\.ya?ml$/.test(f))
    .sort()
    .flatMap((f) => findUnpinnedActions(`${dir}/${f}`, readFileSync(join(dir, f), "utf8")));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const problems = checkWorkflowsDir(".github/workflows");
  if (problems.length) {
    for (const p of problems) console.error(`[verify-actions-pinned] ${p}`);
    process.exit(1);
  }
  console.log("[verify-actions-pinned] todas as Actions estão fixadas por SHA com comentário de versão.");
}
