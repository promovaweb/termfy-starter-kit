# termfy-init no kit Bun

Complementa o `SKILL.md` com os comandos e caminhos do
`termfy-starter-kit-bun`. As seções seguem a ordem da skill.

## Passos do setup

2. Instale as dependências com `bun install`.
3. Bootstrap com todos os campos conhecidos (`scripts/init.ts`):

   ```bash
   bun run init -- --name <bin> --title "<Título>" --description "<frase>" --author "<Autor>" --repository <url> --site <url>
   ```

5. Regenere o OpenCLI com `bun run opencli`. Os metadados ficam no
   `package.json`.
6. Identidade nos modos do binário (na web, `bun run serve` com `<BIN>_HOME`
   temporário e `curl` em `/healthz`):

   ```bash
   bun run dev -- --version
   bun run dev -- about --json
   bun run dev -- mcp --list
   ```

   Sem TTY, use o teste `tests/tui.test.ts`, que monta a interface no
   renderer de teste.

7. `bun run validate` encadeia typecheck, testes, `skills:check`,
   `agents:check`, `opencli:check`, `docs:check` e build.

## Manutenção das skills

1. A versão fica em `package.json`.
2. Os scripts do projeto são `skills:install`, `skills:update` e
   `skills:check`.
3. Com somente Termfy instalado, use `bun run skills:update` para atualizar
   ou `bun run skills:install` para instalar e reparar.
4. Execute `bun run skills:check` e leia os avisos de compatibilidade.

## Checklist do bootstrap

### Antes

- [ ] `bun --version` responde 1.4.4 ou superior.

### Depois do `bun run init`

- [ ] `package.json`: `name`, `bin`, `description`, bloco `termfy` e `repository` atualizados.
- [ ] `bun run skills:check` confirma as skills do framework em `.agents/skills/` e no `skills-lock.json`.
- [ ] `bun run dev -- --version` imprime o nome do binário e a versão de `package.json`.
- [ ] `bun run dev -- about --json` traz `data.author`, `data.site` e `data.repository` preenchidos.
- [ ] A `termfy-clispec` escreveu o `CLISPEC.md` com `bin` e `description` iguais aos de `package.json`.
- [ ] `bun run opencli` regenerou `docs/opencli.json` com a nova identidade.
- [ ] `bun run dev -- config path` aponta para `~/.<bin>/`.

### O que o bootstrap não faz

- Não altera `src/` nem `docs/`: ambos leem o manifesto em tempo de execução.
- O primeiro commit usa a versão de `package.json`.

### Erros comuns

| Sintoma | Causa | Ação |
| --- | --- | --- |
| `--version` ainda mostra `termfy` | `package.json` não foi regravado | confira permissões e rode o bootstrap de novo |
| teste `cli.test.ts` falha em `--help` | comando removido do registro | registre de novo ou ajuste o teste |
| `opencli:check` falha | registro mudou | `bun run opencli` e commit do `docs/opencli.json` |

## Compatibilidade

Starter kit a partir da v0.9.0: specs em Markdown puro, sem command
`spec`, e o kit não traz `CLISPEC.md` nem `specs/`. Os caminhos citados
(`scripts/init.ts`, `docs/customize-template.md`, `tests/tui.test.ts`)
existem nessa faixa.
