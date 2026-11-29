# purelife-web

Site institucional estático do Pure Life Ministries Brasil (Astro SSG + ilhas Preact + Tailwind v4), publicado no Cloudflare Pages.

[![CI](https://github.com/purelifeministriesbrasil/frontend/actions/workflows/ci.yml/badge.svg)](https://github.com/purelifeministriesbrasil/frontend/actions/workflows/ci.yml)
[![CodeQL](https://github.com/purelifeministriesbrasil/frontend/actions/workflows/codeql.yml/badge.svg)](https://github.com/purelifeministriesbrasil/frontend/actions/workflows/codeql.yml)
[![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue.svg)](LICENSE)

> Parte do ecossistema Pure Life Ministries Brasil: [backend](https://github.com/purelifeministriesbrasil/backend) · [frontend](https://github.com/purelifeministriesbrasil/frontend) · [documentação](https://purelifeministriesbrasil.github.io/documentation/)

## Sumário

1. [Visão geral](#1-visão-geral)
2. [Início rápido](#2-início-rápido)
3. [Comandos](#3-comandos)
4. [Estrutura do repositório](#4-estrutura-do-repositório)
5. [Configuração](#5-configuração)
6. [Qualidade e CI](#6-qualidade-e-ci)
7. [Publicação e reversão](#7-publicação-e-reversão)
8. [Manutenção](#8-manutenção)
9. [Governança](#9-governança)

## 1. Visão geral

| Item | Valor |
|---|---|
| Pacote | `purelife-web` |
| Renderização | Astro `output: 'static'`; formulários como ilhas Preact (`preact/compat`) |
| Estilos | Tailwind CSS v4 (`@tailwindcss/vite`); folhas nunca inline (`inlineStylesheets: 'never'`) |
| Hospedagem | Cloudflare Pages, projeto `purelife-site` |
| Endereço provisório | https://purelife-site.pages.dev |
| Endereço oficial | https://purelifeministriesbrasil.org (após a troca de domínio) |
| API | Cloudflare Worker do repositório [backend](https://github.com/purelifeministriesbrasil/backend); o navegador nunca acessa o banco |
| Sitemap | `@astrojs/sitemap`, excluindo `/triagem`, `/doar/obrigado`, `/newsletter` e `/404` |

Rotas (`src/pages/`): `/`, `/sobre/`, `/programas/`, `/programas/residencial/`, `/curso/`, `/triagem/`, `/triagem/recebido/`, `/doar/`, `/doar/obrigado/`, `/editora/`, `/conferencia/`, `/viagem-eua/`, `/campus/`, `/perguntas-frequentes/`, `/contato/`, `/politica-de-privacidade/`, `/newsletter/confirmar/`, `/newsletter/cancelar/`, `/404`.

## 2. Início rápido

Pré-requisitos:

| Ferramenta | Versão |
|---|---|
| Node.js | 22 (`.nvmrc`; mesma versão do CI) |
| pnpm | 12.18.0 (campo `packageManager`; conferido por `pnpm verify:pnpm`) |

1. Instale as dependências.

```bash
pnpm install --frozen-lockfile
```

2. Rode o servidor local (http://localhost:4321).

```bash
pnpm dev
```

3. Gere o build com as quatro variáveis `PUBLIC_*` explícitas (mesmos valores do job `verify` do CI), para que um `.env` local antigo nunca entre no build.

```bash
PUBLIC_SITE_ORIGIN=https://purelifeministriesbrasil.org PUBLIC_API_URL=https://api.purelifeministriesbrasil.org PUBLIC_TURNSTILE_SITE_KEY=1x00000000000000000000AA PUBLIC_ENABLE_PIX_GATEWAY=false pnpm ci:verify
```

`1x00000000000000000000AA` é a chave de teste oficial (pública) do Turnstile. Para desenvolvimento com `.env`, copie `.env.example` (só contém valores públicos).

## 3. Comandos

| Comando | O que faz |
|---|---|
| `pnpm dev` | `astro dev` |
| `pnpm build` | `astro build` + `scripts/generate-csp.mjs` (grava a CSP em `dist/_headers`) |
| `pnpm preview` | `astro preview` (não aplica `_headers`) |
| `pnpm astro` | CLI do Astro |
| `pnpm typecheck` | `astro check` + `tsc --noEmit` |
| `pnpm verify:topology` | `scripts/verify-topology.mjs`: páginas exigidas existem como HTML estático; CSP sem `'unsafe-inline'`/`'unsafe-eval'` |
| `pnpm verify:no-inline-style` | `scripts/verify-no-inline-style.mjs`: proíbe atributos `style=` no HTML gerado |
| `pnpm verify:dist-secrets` | `scripts/verify-dist-secrets.mjs`: falha se `dist/` contiver algo com cara de credencial |
| `pnpm verify:actions-pinned` | `scripts/verify-actions-pinned.mjs`: toda Action de `.github/workflows/*.yml` deve usar SHA de 40 caracteres com comentário `# vX.Y.Z` |
| `pnpm verify:pnpm` | `scripts/verify-package-manager.mjs`: confere a versão do pnpm |
| `pnpm test:unit` / `pnpm test:coverage` | Vitest + Testing Library (jsdom) em `tests/unit/`: formulários (newsletter, triagem, contato), Pix manual, `?assunto=`, modelo de `_headers` e verificador de Actions. `test:coverage` mede só os fluxos críticos |
| `pnpm test:e2e` | Playwright (Chromium) em `tests/e2e/` sobre o `dist/` servido por `astro preview`; **gere o build antes** (`pnpm build` com as variáveis de teste do job `verify`). API e Turnstile são simulados; nada é enviado de verdade. Primeira vez: `pnpm exec playwright install chromium` |
| `pnpm test` | `test:unit` e depois `test:e2e` |

`scripts/verify-schema-sync.mjs` não tem script no `package.json`; é chamado pelo workflow `schema-sync.yml`.

## 4. Estrutura do repositório

| Caminho | Conteúdo |
|---|---|
| `public/_headers` | Headers de segurança e cache; `__CSP__` é substituído no build |
| `public/_redirects` | Redirecionamentos 301 dos endereços antigos |
| `public/fonts/` | Fontes auto-hospedadas |
| `scripts/` | Geração da CSP e verificações do CI (ver `scripts/README.md`) |
| `src/assets/images/` | Imagens otimizadas pelo `astro:assets` (`books/`, `campus/`, logos, banners) |
| `src/components/` | Componentes por área (`home/`, `layout/`, `forms/`, `donations/`, `programs/`, `course/`, `about/`, `ui/`) |
| `src/data/` | Conteúdo em TypeScript: `programs.ts`, `testimonials.ts`, `campus-photos.ts`, `timeline.ts`, `usa-trip.ts` |
| `src/layouts/` | `BaseLayout.astro`, `ContentLayout.astro` |
| `src/lib/` | `site-config.ts`, `api.ts`, `seo.ts`, `reveal.ts` |
| `src/pages/` | Rotas (cada arquivo vira uma página) |
| `src/schemas/` | Contratos de validação, byte a byte idênticos ao backend |
| `src/styles/` | `global.css`, `tokens.css`, `fonts.css` |
| `.github/` | Workflows, `dependabot.yml`, `CODEOWNERS`, modelos de issue e PR |
| `.editorconfig`, `.nvmrc`, `.gitattributes` | Padrões de editor, versão do Node (22) e fim de linha |

## 5. Configuração

Todas as variáveis são públicas (vão para o HTML/JS). Nenhum segredo pertence a este repositório.

| Variável | Uso | CI (`verify`) | Produção (`deploy`) |
|---|---|---|---|
| `PUBLIC_SITE_ORIGIN` | Origem pública do site | `https://purelifeministriesbrasil.org` (env do workflow) | `https://purelifeministriesbrasil.org` (env do workflow) |
| `PUBLIC_API_URL` | Base da API; entra na CSP (`connect-src`, `form-action`) | `https://api.purelifeministriesbrasil.org` | `https://api.purelifeministriesbrasil.org` |
| `PUBLIC_TURNSTILE_SITE_KEY` | Site key do widget Turnstile | `1x00000000000000000000AA` (teste) | Variável do repositório `PUBLIC_TURNSTILE_SITE_KEY`; chaves de teste são recusadas |
| `PUBLIC_ENABLE_PIX_GATEWAY` | `true` liga o PIX dinâmico; `false` mostra a chave PIX institucional | `false` | `false` |

Os valores de CI e produção estão em `.github/workflows/ci.yml`. O secret `CLOUDFLARE_API_TOKEN` é usado só pelo passo de publicação.

## 6. Qualidade e CI

| Arquivo | Gatilho | Check | Garante |
|---|---|---|---|
| `ci.yml` | push e PR para `main` | `Typecheck, Static Build, CSP and Topology` | Versão do pnpm, `pnpm install --frozen-lockfile`, `pnpm ci:verify`, Wrangler, `pnpm test:coverage` e `pnpm test:e2e` (traces anexados em falha) |
| `ci.yml` | push para `main` (após `verify`) | `Deploy to Cloudflare Pages (production)` | Chave Turnstile presente e não de teste; `pnpm ci:verify` com valores de produção; publicação no `purelife-site` |
| `schema-sync.yml` | push e PR para `main`, segunda 12:00 UTC, manual | `src/schemas idêntico ao do backend` | `src/schemas/` igual ao `main` do backend. **Bloqueante** em PR que altera `src/schemas/`, na `main` e no agendamento; em PR que não toca os schemas só avisa. Mudança de schema: mesclar primeiro o backend |
| `codeql.yml` | PR, push em `main` e semanal (segunda) | `Análise de segurança (CodeQL)` | Análise estática de segurança (`security-and-quality`) |

CSP: `scripts/generate-csp.mjs` calcula SHA-256 de cada `<script>` e de cada bloco `<style>` inline; `script-src` e `style-src` ficam sem `'unsafe-inline'`. Dependências são atualizadas pelo Dependabot (`.github/dependabot.yml`).

## 7. Publicação e reversão

| Etapa | Descrição |
|---|---|
| Publicar | Merge no `main` → job `verify` → job `deploy` (`pnpm exec wrangler pages deploy dist --project-name=purelife-site --branch=main`) |
| Wrangler | Dependência de desenvolvimento **fixa** (`wrangler` em versão exata em `package.json` e `pnpm-lock.yaml`), executada localmente (`pnpm exec`); o job `deploy` não baixa nada fora do lockfile. Mesma versão do backend (o Dependabot atualiza os dois; mesclar os PRs juntos); a série 4.x substituiu o `3.114.0` que o workflow baixava por `npx`. O `pages deploy` não tem `--dry-run`: o job `verify` confere versão e flags do subcomando. O `postinstall` do `workerd` fica negado em `pnpm-workspace.yaml` (só serve a `wrangler dev`). Para atualizar: `pnpm add -D -E wrangler@<versão>`, revisar o changelog e manter frontend e backend na mesma versão |
| Pré-requisitos | Secret `CLOUDFLARE_API_TOKEN` e variável `PUBLIC_TURNSTILE_SITE_KEY` (Settings → Secrets and variables → Actions); ambiente `production` |
| Falha | Se `verify` ou as checagens do `deploy` falharem, nada é publicado |
| Reverter | Cloudflare → Workers & Pages → `purelife-site` → Deployments → no deploy anterior, "Rollback to this deployment" |

### 7.1 Mecanismo oficial único de produção

**GitHub Actions** (`ci.yml`, job `deploy`, upload direto com `wrangler pages deploy`) é o único caminho oficial. Motivos: roda as verificações (`ci:verify`, testes), serializa publicações (`concurrency: pages-production`), limita o ambiente `production` à `main`, usa Wrangler fixo e recusa chave Turnstile ausente ou de teste. A **integração Git do Cloudflare Pages deve ficar sem builds automáticos**: ela publicou o mesmo commit minutos antes/depois do Actions (auditoria P4-OPS-005), sem `ci:verify`, e quem terminava por último ficava com os aliases.

Um projeto Pages com integração Git **não pode ser convertido** em upload direto (documentação do Pages); a saída é pausar os builds automáticos e continuar publicando com o Wrangler.

### 7.2 Previews e aliases

- O workflow só publica a `main` (`--branch=main`); PRs **não** geram deployment pelo Actions. Previews públicos (`<hash>.purelife-site.pages.dev`) só existem enquanto a integração Git estiver construindo branches/PRs.
- Política: **sem previews públicos**. Preview branch = *None* e, para o que já existe, política de acesso (Cloudflare Access) no projeto e remoção dos previews antigos.
- Aliases: `purelife-site.pages.dev` e o domínio oficial apontam para o deployment de produção mais recente do projeto; com um único mecanismo, não há corrida entre dois deploys do mesmo commit.

### 7.3 Ações manuais no painel Cloudflare (não versionáveis)

Workers & Pages → `purelife-site`:

1. **Settings → Build → Branch control**: desligar *Enable automatic production branch deployments*.
2. Mesmo lugar: *Preview branch* = **None (Disable automatic branch deployments)**.
3. **Settings → General → Enable access policy** (Cloudflare Access): restringir `*.purelife-site.pages.dev` de preview a quem precisa.
4. **Deployments**: apagar previews antigos de branches que não precisam existir.
5. Confirmar o token `CLOUDFLARE_API_TOKEN` com o menor escopo necessário (Pages: Edit na conta).

### 7.4 Verificação (sem publicar mudança não aprovada)

- Os PRs mostram o check **"Cloudflare Pages"** enquanto a integração Git estiver construindo (verificado em 29/11/2026 nos PRs #53–#61). Depois dos passos 1–2, ele **deve deixar de aparecer** em PRs novos: é o sinal de que a integração Git está pausada.
- No merge seguinte na `main` (qualquer mudança já aprovada), conferir **um único** deployment de produção para o commit: `pnpm exec wrangler pages deployment list --project-name=purelife-site` (com `CLOUDFLARE_API_TOKEN` no ambiente) ou a aba Deployments; o Actions é o dono do alias.
- Resíduo conhecido: a proteção da `main` não vale para administradores (`enforce_admins: false`); um push direto de administrador dispara o deploy sem passar pelos checks de PR (CodeQL e `schema-sync`), mas o job `deploy` ainda roda `verify` e `ci:verify`.

Runbook: [Implantação](https://purelifeministriesbrasil.github.io/documentation/operations/deployment/).

## 8. Manutenção

### Onde editar o conteúdo

| Quero mudar | Arquivo |
|---|---|
| Livros da Editora (catálogo) | `src/pages/editora.astro` |
| Capas dos livros | `src/assets/images/books/` (WebP, ~600 px de largura) |
| Prévia de livros na home | `src/components/home/BooksPreview.astro` |
| Conferência | `src/pages/conferencia.astro` e `src/components/home/ConferencePreview.astro` |
| Perguntas frequentes | `src/pages/perguntas-frequentes.astro` (prévia: `src/components/home/FAQPreview.astro`) |
| Programas | `src/data/programs.ts` |
| Fotos do campus | `src/data/campus-photos.ts` e `src/assets/images/campus/` |
| Depoimentos | `src/data/testimonials.ts` |
| Linha do tempo / Viagem EUA | `src/data/timeline.ts` / `src/data/usa-trip.ts` |
| E-mail, WhatsApps, endereço, redes, chave PIX | `src/lib/site-config.ts` |
| Endereços antigos → novos | `public/_redirects` |
| Schemas de validação | Não editar aqui: alterar no backend e copiar idêntico |

Guias: [Guia do Mantenedor](https://purelifeministriesbrasil.github.io/documentation/operations/maintainer-guide/) · [Gestão de Conteúdo do Site](https://purelifeministriesbrasil.github.io/documentation/operations/content-management/).

## 9. Governança

| Documento | Arquivo |
|---|---|
| Contribuição | [CONTRIBUTING.md](CONTRIBUTING.md) |
| Segurança e LGPD | [SECURITY.md](SECURITY.md) |
| Código de Conduta | [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) |
| Responsáveis pelo código | [.github/CODEOWNERS](.github/CODEOWNERS) |
| Licença | [MIT](LICENSE) |
| Documentação técnica | https://purelifeministriesbrasil.github.io/documentation/ |
