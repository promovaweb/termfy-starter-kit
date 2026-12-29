# termfy-init no kit Go

Complementa o `SKILL.md` com os comandos e caminhos do
`termfy-starter-kit-go`. As seções seguem a ordem da skill.

## Passos do setup

1. Baixe e confira as dependências Go com `go mod download`.
2. Bootstrap com todos os campos conhecidos (`tools/init/main.go`):

   ```bash
   go run ./tools/init --name <bin> --title "<Título>" --description "<frase>" --author "<Autor>" --repository <url> --site <url> --module <modulo>
   ```

   Você também pode chamar pelo `Makefile`:

   ```bash
   make init ARGS='--name <bin> --title "<Título>" --description "<frase>" --author "<Autor>" --repository <url> --site <url>'
   ```

3. Regenere o OpenCLI com `make opencli`. Os metadados ficam em `termfy.toml`
   e o caminho do módulo em `go.mod`.
4. Identidade nos modos do binário:

   ```bash
   go run . --version
   go run . about --json
   go run . mcp --list
   go run . serve --port 0
   ```

   O `serve` imprime o endereço; abra `/healthz` nele e encerre com `Ctrl+C`.

   Sem TTY, use os testes de TUI em `internal/tui/shell_test.go`, que montam
   a interface pelo harness de teste em memória.

5. `make validate` encadeia `fmt`, `vet`, `test`, `test-template`,
   `docs-check`, `skills-check`, `agents-check`, `opencli-check`,
   `web-check` e `build`.

## Manutenção das skills

1. A versão fica em `termfy.toml`.
2. Os alvos do projeto no `Makefile` são `make skills-install`,
   `make skills-update` e `make skills-check` (`go run ./tools/checkskills`).
3. Com somente Termfy instalado, use `make skills-update` para atualizar ou
   `make skills-install` para instalar e reparar.
4. Execute `make skills-check` e leia os avisos de compatibilidade.

## Checklist do bootstrap

### Antes

- [ ] `go version` responde Go 1.27 ou superior.

### Depois do `go run ./tools/init`

- [ ] `termfy.toml`: `bin`, `title`, `version`, `description`, `author`, `site`, `repository` e `starter_kit` atualizados.
- [ ] `go.mod` e imports em `.go`: módulo atualizado para o novo caminho.
- [ ] `make skills-check` confirma as skills do framework em `.agents/skills/` e no `skills-lock.json`.
- [ ] `go run . --version` imprime o nome do binário e a versão de `termfy.toml`.
- [ ] `go run . about --json` traz `data.author`, `data.site` e `data.repository` preenchidos.
- [ ] A `termfy-clispec` escreveu o `CLISPEC.md` com `bin` e `description` iguais aos de `termfy.toml`.
- [ ] `make opencli` regenerou `docs/opencli.json` com a nova identidade.
- [ ] `go run . config path` aponta para `~/.<bin>/`.

### O que o bootstrap não faz

- Não altera a lógica em `internal/` nem o conteúdo de `docs/`: ambos leem o
  manifesto embutido via `embed.go` em tempo de execução. Apenas os imports
  do módulo Go são atualizados nos arquivos `.go`.
- O primeiro commit usa a versão de `termfy.toml`.

### Erros comuns

| Sintoma | Causa | Ação |
| --- | --- | --- |
| `--version` ainda mostra `termfy` | `termfy.toml` não foi regravado | confira permissões e rode `go run ./tools/init` de novo |
| `go test` falha após rename | import antigo em arquivo `.go` | confira o `module` em `go.mod` e ajuste os imports restantes |
| teste `internal/cli/commands/cli_test.go` falha em `--help` | comando removido do registro | registre de novo em `internal/cli/commands/root.go` ou ajuste o teste |
| `make opencli-check` falha | registro mudou | rode `make opencli` e confira o diff de `docs/opencli.json` |

## Compatibilidade

Starter kit Go a partir da v0.1.0: specs em Markdown puro, sem command
`spec`, sem `CLISPEC.md` nem `specs/` iniciais. O modo web existe a partir
da v0.2.0. Os caminhos
citados (`tools/init/main.go`, `docs/customize-template.md`,
`internal/tui/shell_test.go`, `internal/cli/commands/cli_test.go`) existem
nessa faixa.
