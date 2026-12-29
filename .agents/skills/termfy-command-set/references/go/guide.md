# termfy-command-set no kit Go

Complementa o `SKILL.md`, o `naming.md` e o `checklist.md` com os caminhos,
as APIs e os comandos do `termfy-starter-kit-go`. As seções seguem a ordem
da skill.

## Destinos

Crie os arquivos nas pastas existentes conforme os modos solicitados:

- CLI: `internal/cli/commands/<resource>.go`
- MCP: `internal/mcpserver/tools_<resource>.go`
- TUI: `internal/tui/screens/<resource>.go`

O helper de atalho é `tui.ShortcutBadge(ctx.Theme(), key)`.

## Leia antes

- `internal/cli/registry.go`, `internal/cli/commands/root.go`,
  `internal/cli/format.go` e `template/command/example.go`.
- `internal/mcpserver/server.go`, `internal/mcpserver/tools_config.go` e
  `template/tool/example.go`.
- `internal/tui/screen.go`, `internal/tui/components.go`,
  `internal/tui/screens/registry.go` e `template/screen/example.go`.
- `internal/cli/commands/cli_test.go`,
  `internal/mcpserver/integration_test.go`,
  `internal/tui/harness_test.go` e `internal/tui/shell_test.go`.

## Regras

1. Não faça a tool MCP chamar `Command.Run`.
2. Use `*cli.Command` para o agrupador e para cada subcommand. Use
   `app.ErrUsage` para entrada inválida e os demais atalhos de
   `internal/app/errors.go` para falhas previstas. Não chame `os.Exit` nas
   funções compartilhadas.
3. `OptionDefinition.Default` não preenche `ctx.Options`.
4. Declare cada tool como `toolDef` em `internal/mcpserver/tools_<resource>.go`
   com `inputSchema` descrevendo cada campo, `outputSchema` para respostas
   estruturadas e `catalogDescription` concisa. Converta `*app.Error` em
   `errorResult(appErr.Message)` (`IsError: true`).
5. `Render` desenha no `*tui.Canvas` sem bloquear; trabalho lento roda em
   `ctx.Async` e entrega a resposta em `Update`.
6. Teste CLI em subprocesso, MCP com `mcp.NewClient` (in-memory e
   `CommandTransport`) e TUI com `tui.NewModel` em modo `Manual: true`,
   enviando teclas (`tea.KeyPressMsg`) e cliques (`tea.MouseClickMsg`).

## Passos

1. As operações compartilhadas ficam em pacote próprio sob `internal/`. O
   schema de settings é `settingsSchema` em `internal/config/settings.go`.
2. Crie `internal/cli/commands/<resource>.go` usando
   `template/command/example.go` como modelo (removendo
   `//go:build termfytemplate`). Acrescente o agrupador em `Subcommands` de
   `Root()` (`internal/cli/commands/root.go`).
3. Crie `internal/mcpserver/tools_<resource>.go` usando
   `internal/mcpserver/tools_config.go` e `template/tool/example.go` como
   referência. Adicione o grupo em `buildToolDefs`
   (`internal/mcpserver/server.go`).
4. Crie `internal/tui/screens/<resource>.go` usando
   `template/screen/example.go` (removendo `//go:build termfytemplate`).
   Registre a tela em `All()` e `IDs` de `internal/tui/screens/registry.go`.
   Para aba inicial, atualize `tui.initialTab` em
   `internal/config/settings.go`; `--tab` em `internal/cli/commands/tui.go`
   já lê `screens.IDs`.
5. Os testes ficam no mesmo pacote (`*_test.go`) de cada camada.
6. Rode `make opencli`, `make test`, `make vet` e `make docs-check`.
7. Rode `make validate` após a atualização final.

## Nomes e contratos

- A forma dos tipos vem de `cli.Command`, `toolDef` e `tui.Screen`,
  declarados em `internal/cli/registry.go`, `internal/mcpserver/server.go`
  e `internal/tui/screen.go`.
- Use `ctx.Options.String("limit")`, `ctx.Options.String("status")` e
  `ctx.Args`. Em MCP, decodifique o `json.RawMessage` em struct tipado e
  valide valores permitidos antes de executar.
- `cli.Result.Data` deve ser serializável em JSON; a CLI monta o texto com
  `cli.Table`, `cli.Section` e `cli.Blocks` de `internal/cli/format.go`.
- Exit codes: `app.ExitCredentials`, `app.ExitConfig`,
  `app.ExitNetworkOrAPI` e `app.ExitNotFound`. `app.ErrNetwork` conserva o
  status remoto em `Details`. Na tool MCP, converta `*app.Error` em
  `errorResult(...)`. Na screen, trate o erro retornado por `ctx.Async` em
  `Update` e mostre `tui.StateView` com `tui.StateError`.

## Checklist

- CLI: o agrupador usa `*cli.Command`; a família está registrada em `Root()`
  (`internal/cli/commands/root.go`); testes em
  `internal/cli/commands/cli_test.go` ou `<resource>_test.go`.
- MCP: cada tool tem `inputSchema` com `description` por campo e
  `catalogDescription`; o grupo é incluído em `buildToolDefs`
  (`internal/mcpserver/server.go`); `mcp --list` e `session.ListTools`
  mostram os mesmos nomes; `session.CallTool` cobre sucesso, entrada
  inválida e falha prevista; testes seguem
  `internal/mcpserver/mcpserver_test.go` e
  `internal/mcpserver/integration_test.go`.
- TUI: a screen está em `internal/tui/screens/registry.go`; testes no
  harness (`internal/tui/harness_test.go`) cobrem frame, navegação e as
  três larguras (60×16, 80×24 e 120×32).
- Encerramento: `make opencli` regenerou `docs/opencli.json`; `make test`,
  `make vet` e `make docs-check` passaram; `make validate` passou após
  todas as alterações.

## Compatibilidade

Starter kit Go a partir da v0.1.0 (screen com `tui.Table`, `tui.StateView`,
`ctx.Confirm`, `ctx.Prompt`, `ctx.Layout()` e paleta de comandos; specs em
Markdown puro e sem command `spec`). Referências existentes em
`internal/cli/registry.go`, `internal/cli/commands/root.go`,
`internal/mcpserver/server.go`, `internal/tui/screen.go`,
`internal/tui/components.go`, `internal/tui/screens/registry.go`,
`internal/config/settings.go`, `internal/cli/commands/tui.go`,
`template/command/example.go`, `template/tool/example.go`,
`template/screen/example.go`, `internal/cli/commands/cli_test.go`,
`internal/mcpserver/integration_test.go`, `internal/tui/harness_test.go` e
`internal/tui/shell_test.go`.
