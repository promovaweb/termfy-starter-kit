# Equivalências entre as linguagens

O Termfy tem um starter kit por linguagem, com o mesmo contrato de TUI, CLI
e servidor MCP stdio no mesmo executável. O kit Bun traz também o modo web. As
skills dizem o que fazer; esta tabela diz qual comando ou arquivo faz cada
ação em cada kit. Leia `stack` em `termfy.toml`, na raiz do projeto. Sem esse
arquivo, `go.mod` indica Go e `package.json` indica Bun; com os dois
presentes, pergunte à pessoa.

As skills que só citam um ou dois comandos apontam para esta tabela em vez de
ganhar um `references/<stack>/guide.md` próprio. As skills com mais conteúdo
de linguagem têm o seu guide e consultam esta tabela para os comandos comuns.

| Ação | Bun | Go |
| --- | --- | --- |
| Rodar em desenvolvimento | `bun run dev -- <args>` (sem argumentos abre a TUI; `bun run mcp` sobe o servidor MCP; `bun run serve` sobe o modo web) | ainda sem kit |
| Rename do kit (nome, título e metadados iniciais) | `bun run init -- --name <bin> ...` (`scripts/init.ts`) | ainda sem kit |
| Testes | `bun test`, ou `bun test tests/<arquivo>.test.ts` para um arquivo | ainda sem kit |
| Conferir tipos | `bun run typecheck` | ainda sem kit |
| Validação completa | `bun run validate` (typecheck, testes, skills, agentes, OpenCLI, docs e build) | ainda sem kit |
| Gerar o OpenCLI | `bun run opencli`, que grava `docs/opencli.json`; `bun run opencli:check` confere | ainda sem kit |
| Conferir docs | `bun run docs:check` | ainda sem kit |
| Conferir skills | `bun run skills:check` | ainda sem kit |
| Instalar e atualizar skills | `bun run skills:install` e `bun run skills:update` | ainda sem kit |
| Build | `bun run build` (plataforma atual, em `dist/<bin>`) e `bun run build:all` (todas as plataformas), definidos em `scripts/build.ts` | ainda sem kit |
| Metadados e versão | bloco `termfy` e campo `version` do `package.json`; créditos em `src/app/manifest.ts` | ainda sem kit |
| Registro de commands | `src/cli/commands.ts`, um arquivo por command em `src/cli/commands/` | ainda sem kit |
| Registro de telas | `src/tui/screens/index.ts`, um arquivo por tela em `src/tui/screens/` | ainda sem kit |
| Registro de tools | `src/mcp/server.ts`, um grupo de tools por arquivo em `src/mcp/tools/` | ainda sem kit |
| Tabela de exit codes | `src/app/exit-codes.ts` | ainda sem kit |
| Schema de settings | `SETTINGS_SCHEMA` em `src/config/settings.ts` | ainda sem kit |
| Leitura de credenciais | `getCredential("<nome>")` de `src/config/credentials.ts` | ainda sem kit |
| Ler JSON ou YAML de uma documentação | `bun -e` com `JSON.parse` ou `Bun.YAML.parse` | ainda sem kit |

## Compatibilidade das skills sem guide

| Skill | Bun | Go |
| --- | --- | --- |
| `termfy` | starter kit a partir da v0.9.0: specs em Markdown puro, sem command `spec`; scripts `dev`, `skills:check` e `validate` | ainda sem kit |
| `termfy-clispec` | starter kit a partir da v0.9.0: specs em Markdown puro, sem command `spec`; identidade lida do `package.json` | ainda sem kit |
| `termfy-spec` | starter kit a partir da v0.9.0: specs em Markdown puro, sem command `spec`; exit codes em `src/app/exit-codes.ts` | ainda sem kit |
| `termfy-api-import` | starter kit a partir da v0.9.0: specs em Markdown puro, sem command `spec` | ainda sem kit |
| `termfy-docs` | starter kit a partir da v0.9.0, com specs em Markdown puro e sem command `spec`; conferência de docs em `scripts/check-docs.ts` e scripts `docs:check`, `opencli` e `opencli:check` | ainda sem kit |
| `termfy-release` | starter kit a partir da v0.9.0, com specs em Markdown puro e sem command `spec`; versão e `bin` no `package.json`, build em `scripts/build.ts` e scripts `validate` e `opencli` | ainda sem kit |
