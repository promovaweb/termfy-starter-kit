# termfy-brand no kit Go

Complementa o `SKILL.md` com os caminhos, as APIs e os comandos do
`termfy-starter-kit-go`. As seções seguem a ordem da skill.

## Leia antes

- `internal/app/manifest.go`, `termfy.toml`, `embed.go`,
  `internal/tui/theme.go`, `internal/tui/icons.go`,
  `internal/tui/shell.go` e `internal/tui/screens/about.go`.
- `go run ./tools/init` cuida do rename inicial (`tools/init/main.go`).

## Regras

1. Os metadados vivem em `termfy.toml` na raiz (`stack`, `bin`, `title`,
   `version`, `description`, `author`, `site`, `repository`, `license`,
   `starter_kit` e `[[links]]`). `embed.go` embute o arquivo e
   `internal/app/manifest.go` carrega tudo em `app.GetManifest()`.
2. Créditos vivem em `defaultCredits` de `internal/app/manifest.go`, expostos
   por `app.Credits()`. Não remova Go, Cobra, Bubble Tea e MCP Go SDK
   enquanto o binário os usar.
3. O rename é `go run ./tools/init --name <bin>`, que reescreve
   `termfy.toml`, `go.mod`, os imports Go, `Makefile`, `.goreleaser.yaml`,
   `.env.example`, `README.md`, `CONTRIBUTING.md`, `AGENTS.md`,
   `CHANGELOG.md` e `.github/workflows/*.yml`.
4. O tema fica em `internal/tui/theme.go`. No tema `terminal`, a cor de
   marca é o slot ANSI em `DefaultTerminalSlots`, por exemplo
   `Accent: ANSICyan`.
5. A aba About fica em `internal/tui/screens/about.go`; o command `about`
   coleta os dados com `AboutData()` em `internal/cli/commands/about.go`.
6. O título da janela usa `manifest.Title` e os ícones de papel ficam em
   `internal/tui/icons.go`.
7. Regenere com `make opencli` e valide com `make validate`. Confira o
   `CLISPEC.md` contra `termfy.toml`.

### Onde cada dado vive

| Dado | Fonte |
| --- | --- |
| `bin` | `termfy.toml` campo `bin` |
| `title` | `termfy.toml` campo `title` |
| aba ativa | `Screen.Title()` em `internal/tui/screens/` |
| `description` | `termfy.toml` campo `description` |
| `version` | `termfy.toml` campo `version` |
| `author` | `termfy.toml` campo `author` |
| `site` | `termfy.toml` campo `site` |
| `repository` | `termfy.toml` campo `repository` |
| `license` | `termfy.toml` campo `license` |
| `starter_kit` | `termfy.toml` campo `starter_kit` |
| links | blocos `[[links]]` em `termfy.toml` |
| créditos | `defaultCredits` em `internal/app/manifest.go` |
| paleta | `DefaultTerminalSlots` em `internal/tui/theme.go` |
| glifos | `Glyphs` em `internal/tui/theme.go` |
| ícones de papel | `IconSets` em `internal/tui/icons.go` |
| padrões seguidos | painel "Standards" em `internal/tui/screens/about.go` |

### O que `go run ./tools/init` toca

`termfy.toml`, `go.mod`, imports nos arquivos `.go`, `Makefile`,
`.goreleaser.yaml`, `.env.example`, `README.md`, `CONTRIBUTING.md`,
`AGENTS.md`, `CHANGELOG.md` e `.github/workflows/*.yml`. Não altera a lógica
de `internal/` nem o conteúdo de `docs/` ou `CLISPEC.md`.

## Passos

1. `git status --short` e `go run . about --json`.
2. Aplique em `termfy.toml` e, para créditos e paleta, em
   `internal/app/manifest.go` e `internal/tui/theme.go`.
3. Se `bin` mudou, rode `go run ./tools/init --name <bin>` e ajuste
   `CLISPEC.md`.
4. `make opencli` e `make validate`.
5. Confira `go run . --version`, `go run . about`, `go run . --help | head`,
   a aba About nos testes de `internal/tui/shell_test.go` (ou `go run .` em
   terminal) e `go run . mcp --list`.

## Compatibilidade

Starter kit Go a partir da v0.1.0 (tema `terminal` em `tui.theme`, manifesto
em `termfy.toml` embutido por `embed.go`, specs em Markdown puro e sem
command `spec`). Caminhos citados: `termfy.toml`, `internal/app/manifest.go`,
`internal/tui/theme.go`, `internal/tui/icons.go`, `internal/tui/shell.go`,
`internal/tui/screens/about.go`, `internal/cli/commands/about.go`,
`tools/init/main.go`, `CLISPEC.md` e os alvos `make init`, `make opencli` e
`make validate`.
