# termfy-review no kit Go

Complementa o `SKILL.md` e o `checklist.md` com os caminhos, as APIs e as
buscas do `termfy-starter-kit-go`. As seções seguem a ordem da skill e, em
"Consultas", os títulos do `checklist.md`.

## Leia antes

- `internal/cli/registry.go`, `internal/app/exitcodes.go`,
  `internal/app/errors.go`, `internal/config/credentials.go`,
  `internal/mcpserver/server.go` e `internal/tui/theme.go`.

## Regras

1. Na conferência manual, compare Surface com o registry
   (`internal/cli/commands/root.go`), screens
   (`internal/tui/screens/registry.go`), `internal/mcpserver/`,
   `settingsSchema` (`internal/config/settings.go`) e `docs/cli.md`; cada
   `config.GetCredential("<nome>")` em `internal/` deve aparecer em
   Credentials do `CLISPEC.md`.

O helper de atalho citado na introdução é `tui.ShortcutBadge(ctx.Theme(), key)`.

## Consultas

### Escopo e itens da spec

Procure `t.Skip` na busca abaixo.

```bash
git status --short
git diff --stat
git diff
git diff --cached
# Sem o ripgrep na máquina, troque `rg -n` por `grep -rnE`.
rg -n '^Status:|^- \[[xX ]\]' specs/0002-*.md
rg -n '^Status:' specs
make fmt
make vet
make test
make test-template
```

```bash
rg -n 't\.Skip\(' internal tools template
```

### Behavior, Design e fechamento

Não rode `make validate` nesta revisão (ela gera build em `dist/`).

### Conferência manual do CLISPEC.md

```bash
rg -n 'Name:\s*"' internal/cli/commands
rg -n 'var IDs =|func All\(' internal/tui/screens/registry.go
rg -n 'func \(.*\) ID\(\) string' internal/tui/screens
rg -n 'name:\s*"|AddTool|AddResource|AddPrompt' internal/mcpserver
rg -n 'Key:\s*"' internal/config/settings.go
rg -no 'GetCredential\("[^"]+"\)' internal
rg -n 'CREATE TABLE|ALTER TABLE' internal
ls specs
```

### Descriptions e registry

A definição de option é `cli.OptionDefinition`; confira `cli.Command`,
`Run`, `Data` e `Text`/`TextFunc` em `internal/cli/registry.go`. Para tool,
leia as declarações `toolDef` em `internal/mcpserver/` e as propriedades de
`inputSchema`.

```bash
rg -n 'Description:|Arguments:|Options:|ExitCodes:' internal/cli
make opencli-check
```

```bash
rg -n 'description:|catalogDescription:|inputSchema:|outputSchema:' internal/mcpserver
```

### Exit codes

A tabela é `internal/app/exitcodes.go`; as funções de erro ficam em
`internal/app/errors.go`, por exemplo `app.ErrNetwork`.

```bash
cat internal/app/exitcodes.go
rg -n 'os\.Exit|ExitCode|NewError|ExitCodes:' internal tools
rg -n 'app\.Err(Usage|Config|Credentials|Network|NotFound|Permission|NoTTY|MCP|Server|Auth|Interrupted)' internal
```

### Credenciais e canais de saída

Siga o valor desde `config.GetCredential`. Apenas citar `config.Mask` não
comprova ausência do segredo.

```bash
rg -n 'GetCredential|ReadVault|ReadSecret|reveal|Mask\(' internal
rg -n 'fmt\.Print|log\.Print|os\.Stdout|os\.Stderr|StructuredContent|TextContent' internal
rg -n 'credentials|reveal|Mask|mustNotContain|stderr|stdout' internal --glob '*_test.go'
```

### Stdout do MCP

Siga imports e callbacks desde `internal/mcpserver/server.go`. Qualquer
`fmt.Print*` ou escrita em `os.Stdout` alcançada pelo MCP pode contaminar o
JSON-RPC. `os.Stderr` não quebra o protocolo, mas também precisa ser
conferido quanto a segredos.

```bash
rg -n 'fmt\.Print|os\.Stdout' internal/mcpserver internal/config internal/app
rg -n 'buildToolDefs|NewServer|RunStdio' internal/mcpserver internal/cli/commands/mcp.go
go test ./internal/mcpserver/...
```

### Cores da TUI

Cores de screens e componentes devem vir de `internal/tui/theme.go`; as
sequências ANSI do CLI ficam em `internal/cli/format.go`. No tema
`terminal`, cada cor sai dos 16 slots ANSI ou de `DefaultColor`.

```bash
rg -n '#[0-9a-fA-F]{3,8}\b|rgb\(|hsl\(' internal/tui --glob '!theme.go'
rg -n 'Theme\(\)|DefaultColor|ANSI' internal/tui
```

### Ações, clique e ícones da TUI

Cada elemento clicável registra `c.Zone` e cada controle focável registra
`c.Focusable`. Nenhum glifo de ícone fixo fora de `internal/tui/icons.go` e
`tui.Glyphs` em `internal/tui/theme.go`; as screens usam `ctx.Icons()` e
`tui.WithIcon`.

```bash
rg -n 'Actions\(\)|tui\.Action|Keys:' internal/tui
rg -n 'c\.Zone|c\.Focusable|ShortcutBadge' internal/tui
rg -n 'WithIcon|ctx\.Icons' internal/tui
rg -n 'ctx\.Layout|Layout(Wide|Medium|Compact)' internal/tui
rg -n 'ctx\.(Confirm|Prompt|Choose|Secret)|Danger:|Secret:|Validate:' internal/tui
rg -n 'Watch\(\)|OnPause|OnResume|ctx\.Async|Motion\(\)' internal/tui
rg -n 'newHarness\(t, (60|80|120)' internal/tui
```

### Documentação e idioma

A conferência de docs é `make docs-check` (`go run ./tools/checkdocs`).
Leia strings, comentários e identificadores. Confira os nomes contra
`settingsSchema`, registry e catalog.

```bash
make docs-check
rg -n -i 'risco|decisão|evidência|critério|inventário|atrito|bloqueio|\bem\s+que\b|—' docs --glob '*.md'
rg -n '[À-ÿ]|\b(obter|salvar|arquivo|chave|valor|erro|saida|comando|credencial|nao|retorna|cria)\b' internal tools template --glob '*.go'
```

### Encerrar sem editar

Não execute `make opencli` nem `make build` nesta revisão.

```bash
git status --short
git diff --stat
```

## Compatibilidade

Starter kit Go a partir da v0.1.0, com paleta de comandos em `Ctrl+K`,
diálogos `Confirm`, `Prompt`, `Choose` e `Secret`, `ctx.Layout()` com
`LayoutWide`, `LayoutMedium` e `LayoutCompact`, toasts, `Watch()`,
`OnPause`/`OnResume`, `tui.motion`, tema `terminal` com slots ANSI, specs
em Markdown puro e sem command `spec`. Caminhos usados incluem `specs/`,
`internal/cli/commands/root.go`, `internal/cli/registry.go`,
`internal/app/exitcodes.go`, `internal/app/errors.go`,
`internal/config/credentials.go`, `internal/mcpserver/server.go`,
`internal/tui/theme.go`, `internal/tui/screens/registry.go`,
`internal/mcpserver/`, `internal/tui/harness_test.go` e `docs/cli.md`.
