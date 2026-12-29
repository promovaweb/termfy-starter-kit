# Equivalências entre as linguagens

O Termfy tem um starter kit por linguagem, com o mesmo contrato de TUI, CLI,
servidor MCP stdio e modo web no mesmo executável. As skills dizem o que fazer; esta tabela diz qual comando ou arquivo faz cada
ação em cada kit. Leia `stack` em `termfy.toml`, na raiz do projeto. Sem esse
arquivo, `go.mod` indica Go e `package.json` indica Bun; com os dois
presentes, pergunte à pessoa.

As skills que só citam um ou dois comandos apontam para esta tabela em vez de
ganhar um `references/<stack>/guide.md` próprio. As skills com mais conteúdo
de linguagem têm o seu guide e consultam esta tabela para os comandos comuns.

| Ação | Bun | Go |
| --- | --- | --- |
| Rodar em desenvolvimento | `bun run dev -- <args>` (sem argumentos abre a TUI; `bun run mcp` sobe o servidor MCP; `bun run serve` sobe o modo web) | `go run . <args>` ou `make dev ARGS="<args>"` (sem argumentos abre a TUI; `go run . mcp` sobe o servidor MCP; `go run . serve` sobe o modo web) |
| Rename do kit (nome, título e metadados iniciais) | `bun run init -- --name <bin> ...` (`scripts/init.ts`) | `go run ./tools/init --name <bin> ...` ou `make init ARGS="--name <bin> ..."` (`tools/init/main.go`) |
| Testes | `bun test`, ou `bun test tests/<arquivo>.test.ts` para um arquivo | `make test` (`go test ./...`), ou `go test ./internal/<pacote>/...` para um pacote; `make test-template` para os stubs |
| Conferir tipos | `bun run typecheck` | `make vet` (`go vet ./...`) e `make fmt` (`command gofmt -l .`) |
| Validação completa | `bun run validate` (typecheck, testes, skills, agentes, OpenCLI, docs e build) | `make validate` (fmt, vet, test, test-template, docs-check, skills-check, agents-check, opencli-check, web-check e build) |
| Gerar o OpenCLI | `bun run opencli`, que grava `docs/opencli.json`; `bun run opencli:check` confere | `make opencli`, que grava `docs/opencli.json`; `make opencli-check` (`go run ./tools/checkopencli`) confere |
| Conferir docs | `bun run docs:check` | `make docs-check` (`go run ./tools/checkdocs`) |
| Conferir skills | `bun run skills:check` | `make skills-check` (`go run ./tools/checkskills`) |
| Instalar e atualizar skills | `bun run skills:install` e `bun run skills:update` | `make skills-install` e `make skills-update` |
| Build | `bun run build` (plataforma atual, em `dist/<bin>`) e `bun run build:all` (todas as plataformas), definidos em `scripts/build.ts` | `make build` (`CGO_ENABLED=0 go build -o dist/<bin> .`) e `make build-all` (todas as plataformas), definidos no `Makefile` |
| Metadados e versão | bloco `termfy` e campo `version` do `package.json`; créditos em `src/app/manifest.ts` | `termfy.toml` na raiz (embutido via `embed.go`); leitura e créditos em `internal/app/manifest.go` |
| Registro de commands | `src/cli/commands.ts`, um arquivo por command em `src/cli/commands/` | `Root()` em `internal/cli/commands/root.go`, um arquivo por command em `internal/cli/commands/` |
| Registro de telas | `src/tui/screens/index.ts`, um arquivo por tela em `src/tui/screens/` | `All()` e `IDs` em `internal/tui/screens/registry.go`, um arquivo por tela em `internal/tui/screens/` |
| Registro de páginas web | rotas em `src/web/app/app.tsx` e menu `NAV` em `src/web/app/shell.tsx`, um arquivo por página em `src/web/pages/` | rotas em `web/app/app.tsx` e menu `NAV` em `web/app/shell.tsx`, um arquivo por página em `web/pages/`; `make web` regrava `internal/web/dist/` |
| Registro de tools | `src/mcp/server.ts`, um grupo de tools por arquivo em `src/mcp/tools/` | `buildToolDefs` em `internal/mcpserver/server.go`, um grupo de tools por arquivo `internal/mcpserver/tools_<grupo>.go` |
| Tabela de exit codes | `src/app/exit-codes.ts` | `internal/app/exitcodes.go` |
| Schema de settings | `SETTINGS_SCHEMA` em `src/config/settings.ts` | `settingsSchema` em `internal/config/settings.go` |
| Leitura de credenciais | `getCredential("<nome>")` de `src/config/credentials.ts` | `config.GetCredential("<nome>")` de `internal/config/credentials.go` |
| Ler JSON ou YAML de uma documentação | `bun -e` com `JSON.parse` ou `Bun.YAML.parse` | `go run` com `encoding/json` da biblioteca padrão ou `jq` |

## Compatibilidade das skills sem guide

| Skill | Bun | Go |
| --- | --- | --- |
| `termfy` | starter kit a partir da v0.9.0: specs em Markdown puro, sem command `spec`; scripts `dev`, `skills:check` e `validate` | starter kit a partir da v0.1.0: specs em Markdown puro, sem command `spec`; alvos `make dev`, `make skills-check` e `make validate` |
| `termfy-clispec` | starter kit a partir da v0.9.0: specs em Markdown puro, sem command `spec`; identidade lida do `package.json` | starter kit a partir da v0.1.0: specs em Markdown puro, sem command `spec`; identidade lida de `termfy.toml` |
| `termfy-spec` | starter kit a partir da v0.9.0: specs em Markdown puro, sem command `spec`; exit codes em `src/app/exit-codes.ts` | starter kit a partir da v0.1.0: specs em Markdown puro, sem command `spec`; exit codes em `internal/app/exitcodes.go` |
| `termfy-api-import` | starter kit a partir da v0.9.0: specs em Markdown puro, sem command `spec` | starter kit a partir da v0.1.0: specs em Markdown puro, sem command `spec` |
| `termfy-docs` | starter kit a partir da v0.9.0, com specs em Markdown puro e sem command `spec`; conferência de docs em `scripts/check-docs.ts` e scripts `docs:check`, `opencli` e `opencli:check` | starter kit a partir da v0.1.0, com specs em Markdown puro e sem command `spec`; conferência de docs em `tools/checkdocs/main.go` e alvos `make docs-check`, `make opencli` e `make opencli-check` |
| `termfy-release` | starter kit a partir da v0.9.0, com specs em Markdown puro e sem command `spec`; versão e `bin` no `package.json`, build em `scripts/build.ts` e scripts `validate` e `opencli` | starter kit a partir da v0.1.0, com specs em Markdown puro e sem command `spec`; versão e `bin` em `termfy.toml`, build no `Makefile` e `.goreleaser.yaml`, alvos `make validate` e `make opencli` |
