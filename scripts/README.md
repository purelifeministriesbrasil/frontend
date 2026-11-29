# `scripts/` — build e verificações

Scripts Node sem dependências externas, executados pelos comandos do `package.json`.

| Script | Comando | O que faz | Falha quando |
|---|---|---|---|
| `generate-csp.mjs` | `pnpm build` (após o `astro build`) | Lê `public/_headers`, calcula o SHA-256 de cada script e de cada bloco `<style>` inline do HTML gerado (a CSP não usa `'unsafe-inline'`) e grava a CSP final em `dist/_headers`, incluindo a origem de `PUBLIC_API_URL` e o Turnstile. Lê `PUBLIC_API_URL` do ambiente e, se ausente, do `.env` local (o log informa a origem); vazia = mesma origem | `PUBLIC_API_URL` inválida ou handler inline (`on*=`) |
| `verify-topology.mjs` | `pnpm verify:topology` | Confere que as 19 páginas esperadas existem em `dist/` como HTML estático e que, em rotas de teste, cada header de segurança de `dist/_headers` tem um único valor efetivo (modelo em `headers-model.mjs`, que reproduz a regra do Pages: `! Nome` remove, valores repetidos em regras sobrepostas são unidos por vírgula), sem `Access-Control-Allow-Origin` | Página faltando ou renderizada no servidor; header de segurança ausente, duplicado ou combinado; Referrer-Policy diferente do esperado; CORS aberto |
| `verify-no-inline-style.mjs` | `pnpm verify:no-inline-style` | Procura `style="…"`, `@import` externo e fontes de sistema indevidas no HTML | Qualquer ocorrência |
| `verify-dist-secrets.mjs` | `pnpm verify:dist-secrets` | Procura padrões de credenciais de servidor e nomes de variáveis exclusivas do servidor em `dist/` (o valor encontrado nunca é impresso) | Qualquer ocorrência |

`verify-actions-pinned.mjs` (`pnpm verify:actions-pinned`) falha se alguma Action de `.github/workflows/*.yml` não estiver fixada por SHA de 40 caracteres com comentário de versão (`# vX.Y.Z`). O Dependabot (`github-actions`) atualiza SHA e comentário juntos.

Os verificadores rodam juntos em `pnpm ci:verify`, no CI (e no job `deploy`); o Cloudflare Pages não faz o build da produção (ver README §7). Para builds locais, defina as quatro variáveis
`PUBLIC_*` explicitamente (valores de teste do job `verify` em `.github/workflows/ci.yml`) para não herdar o `.env` de produção.

Ao criar uma página nova, acrescente-a à lista de `verify-topology.mjs`. `headers-model.mjs` é apenas um módulo (sem comando próprio) usado por essa verificação.

Ao criar uma rota com `Referrer-Policy` ou outro header de segurança próprio em `public/_headers`, use `! Nome` antes de redefini-lo e acrescente a rota a `PROBE_ROUTES` em `verify-topology.mjs`.
