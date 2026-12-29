# termfy-brand no kit Bun

Complementa o `SKILL.md` com os caminhos, as APIs e os comandos do
`termfy-starter-kit-bun`. As seções seguem a ordem da skill.

## Leia antes

- `src/app/manifest.ts`, o bloco `termfy` do `package.json`,
  `src/tui/theme.ts`, `src/tui/index.ts` e `src/tui/screens/about.ts`.
- `bun run init` cuida do rename inicial (`scripts/init.ts`).

## Regras

1. Os metadados são o bloco `termfy` do `package.json` mais `name`,
   `version`, `description` e `license`. `src/app/manifest.ts` lê dali.
2. Créditos vivem em `credits` de `src/app/manifest.ts`. Não remova Bun,
   OpenTUI e MCP SDK enquanto o binário os usar.
3. O rename é `bun run init -- --name <bin>`, que reescreve `package.json`,
   `.env.example`, `README.md`, `AGENTS.md`, `CHANGELOG.md` e workflows.
5. O tema é `src/tui/theme.ts`. No tema `terminal`, a cor de marca é o slot
   ANSI em `DEFAULT_TERMINAL_SLOTS`, por exemplo `accent: ANSI.cyan`.
6. A aba About é `src/tui/screens/about.ts`; o command `about` coleta os
   dados com `aboutData()` em `src/cli/commands/about.ts`.
7. O título da janela usa `manifest.title`; o logotipo da aba About usa
   `ASCIIFont` do OpenTUI. Os ícones de papel ficam em `src/tui/icons.ts`.
8. Regenere com `bun run opencli` e valide com `bun run validate`. Confira
   o `CLISPEC.md` contra o `package.json`.

### Onde cada dado vive

| Dado | Fonte |
| --- | --- |
| `bin` | `package.json` → `termfy.bin` (ou `name`) |
| `title` | `package.json` → `termfy.title` |
| aba ativa | `Screen.title` de `src/tui/screens/` |
| `description` | `package.json` → `description` |
| `version` | `package.json` → `version` |
| `author` | `package.json` → `termfy.author` |
| `site` | `package.json` → `termfy.site` |
| `repository` | `package.json` → `termfy.repository`; `repository.url` do `package.json` acompanha |
| `license` | `package.json` → `license` |
| `framework` | `package.json` → `termfy.framework` |
| links | `package.json` → `termfy.links` (`label` e `url` com `https://`), exibidos no rodapé do app web e no `about` |
| favicon e logo do app web | arquivos de `src/web/brand/`, trocados com os mesmos nomes |
| créditos | `credits` em `src/app/manifest.ts` |
| paleta | `DEFAULT_TERMINAL_SLOTS` em `src/tui/theme.ts` |
| glifos | `glyphs` em `src/tui/theme.ts` |
| ícones de papel | `iconSets` em `src/tui/icons.ts` |
| padrões seguidos | painel "Standards" em `src/tui/screens/about.ts` |

### O que `bun run init` toca

`package.json` (`name`, `bin`, `description`, bloco `termfy`,
`repository`), `.env.example`, `README.md`, `AGENTS.md`, `CHANGELOG.md` e
`.github/workflows/*.yml`. Não toca em `src/`, `docs/` nem `CLISPEC.md`.

## Passos

1. `git status --short` e `bun run dev -- about --json`.
3. Aplique no `package.json` (bloco `termfy` e campos raiz) e, para
   créditos e paleta, em `src/app/manifest.ts` e `src/tui/theme.ts`.
4. Se `bin` mudou, rode `bun run init` e ajuste `CLISPEC.md`.
5. `bun run opencli` e `bun run validate`.
6. `bun run dev -- --version`, `bun run dev -- about`,
   `bun run dev -- --help | head`, o título da janela do terminal ao abrir a
   TUI, a aba About no teste `tests/tui.test.ts` (ou `bun run dev` em
   terminal) e `bun run dev -- mcp --list`.

## Compatibilidade

Starter kit a partir da v0.12.0 (título da janela com `manifest.title` e a
aba ativa; logotipo opcional da aba About em `ASCIIFont`, no layout wide;
tema `terminal` em `tui.theme`; specs em Markdown puro, sem command
`spec`). Caminhos citados: `package.json`, `src/app/manifest.ts`,
`src/tui/theme.ts`, `src/tui/index.ts`, `src/tui/screens/about.ts`,
`src/cli/commands/about.ts`, `scripts/init.ts`, `CLISPEC.md` e os scripts
`init`, `opencli` e `validate`.
