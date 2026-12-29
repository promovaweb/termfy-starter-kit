# termfy-test no kit Go

Complementa o `SKILL.md`, o `patterns.md` e o `coverage.md` com os
caminhos, as APIs e os comandos do `termfy-starter-kit-go`. As seções
seguem a ordem da skill. O código copiável está em
[patterns.md](patterns.md).

O helper de atalho citado na introdução é `tui.ShortcutBadge(ctx.Theme(), key)`.

## Leia antes

- `internal/cli/commands/cli_test.go`,
  `internal/mcpserver/mcpserver_test.go`,
  `internal/mcpserver/integration_test.go`,
  `internal/tui/harness_test.go`, `internal/tui/shell_test.go` ou
  `internal/config/config_test.go`, conforme a área.

## Regras

1. Os testes ficam junto aos pacotes (`*_test.go`) em `internal/` e rodam
   com `make test` (`go test ./...`). Os stubs em `template/` rodam com
   `make test-template` (`go test -tags termfytemplate ./template/...`).
2. Rode a CLI em subprocesso compilando o binário em `t.TempDir()` com
   `CGO_ENABLED=0`, passando `config.HomeVariable()` apontando para outro
   `t.TempDir()` e `NO_COLOR=1`.
3. Use `app.ExitCode` de `internal/app/exitcodes.go`. Teste o contrato
   público de `*cli.Command`.
4. Use `mcp.NewClient` com `mcp.NewInMemoryTransports()` para catálogo e
   schemas, e `&mcp.CommandTransport` contra o binário compilado para stdio.
5. Monte a TUI com `tui.NewModel` (`Manual: true`) pelo harness de
   `internal/tui/harness_test.go`. Envie teclas com `h.key(...)`, cliques
   com `h.click(...)` / `h.clickText(...)` e confira `h.text()` e
   `h.checkGeometry(w, ht)`. Ao acrescentar uma aba, confira os testes que
   percorrem todas elas em `internal/tui/shell_test.go`.
6. Remova `config.MasterKeyVariable()` do ambiente do subprocesso. Em
   testes in-process de config e TUI, use `t.Setenv`, que restaura tudo ao
   encerrar.
7. Não use `t.Parallel()` em testes que chamam `t.Setenv`.
8. Não fixe quantidade de commands nem posição de abas: compare com
   `commands.Root().Subcommands` e use `tabKey(t, "<id>")` nos testes da TUI.
9. Pacote novo que lê ou grava em `~/.<bin>/` ganha um `main_test.go` com
   `TestMain`, no modelo de `internal/auth/main_test.go`. Ele aponta a pasta
   de dados para uma temporária, e nenhum teste toca a pasta real de quem roda.

## Passos

1. Rode o pacote alterado, por exemplo
   `go test -v ./internal/cli/commands/...`. Depois rode `make vet` e
   `make test`.
2. Rode `make validate`.

## Cobertura

- Command: `app.ExitUsage` para entrada inválida; `app.ErrNetwork`
  produzindo `app.ExitNetworkOrAPI`.
- Tool MCP: presença em `session.ListTools` igual a `DescribeServer()` e
  chamada por `session.CallTool`; entrada inválida retornando `IsError: true`.
- Screen: cada `tui.Action` testada por tecla (`h.key`) e por clique
  (`h.clickText` ou `h.click`), além de `Tab`/`Shift+Tab` e das três
  larguras (`60×16`, `80×24`, `120×32`).
- Web: `server.NewContext` e `server.NewHandler` sobre `httptest`, no modelo
  de `internal/server/server_test.go`; páginas novas entram em
  `web/tests/browser.mjs` (`node web/tests/browser.mjs`).
- Configuração: padrões de `settingsSchema`, conversão em `ConvertValue`,
  migração de `settings.json` legado e `config.GetCredential` para nome
  existente e ausente.
- Fechamento: `make vet`, `make test`, `make test-template` e `make validate`.

## Compatibilidade

Starter kit Go a partir da v0.1.0 (paleta de comandos, diálogos
`Confirm`/`Prompt`/`Choose`/`Secret`, `ctx.Layout()` com `LayoutWide`,
`LayoutMedium` e `LayoutCompact`, `Watch()`, `OnPause`/`OnResume`, tema
`terminal` em `tui.theme`, specs em Markdown puro e sem command `spec`).
Caminhos usados incluem `specs/`, `main.go`, `internal/cli/registry.go`,
`internal/app/exitcodes.go`, `internal/config/paths.go`,
`internal/config/settings.go`, `internal/config/credentials.go`,
`internal/mcpserver/server.go`, `internal/tui/shell.go`,
`internal/tui/components.go` e `internal/tui/harness_test.go`.
