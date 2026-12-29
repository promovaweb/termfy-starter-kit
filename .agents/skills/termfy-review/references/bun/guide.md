# termfy-review no kit Bun

Complementa o `SKILL.md` e o `checklist.md` com os caminhos, as APIs e
as buscas do `termfy-starter-kit-bun`. As seções seguem a ordem da skill e,
em "Consultas", os títulos do `checklist.md`.

## Leia antes

- `src/cli/registry.ts`, `src/app/exit-codes.ts`, `src/app/errors.ts`,
  `src/config/credentials.ts`, `src/mcp/server.ts` e `src/tui/theme.ts`.

## Regras

8. Na conferência manual, Surface contra registry, screens, `src/mcp/`,
   `SETTINGS_SCHEMA` e `docs/cli.md`; cada `getCredential("<nome>")` de
   `src/` contra Credentials.

O helper de atalho citado na introdução é `shortcutBadge(tecla, ctx.theme)`.

## Consultas

### Escopo e itens da spec

Procure `.skip`, `.todo` e `.only` na busca abaixo.

```bash
git status --short
git diff --stat
git diff
git diff --cached
# Sem o ripgrep na máquina, troque `rg -n` por `grep -rnE`.
rg -n '^Status:|^- \[[xX ]\]' specs/0002-*.md
rg -n '^Status:' specs
bun run typecheck
bun test
```

```bash
rg -n '\b(test|it|describe)\.(skip|todo|only)|expect\(' tests
```

### Behavior, Design e fechamento

Não rode `bun run validate` nesta revisão.

### Conferência manual do CLISPEC.md

```bash
rg -n 'name: "' src/cli/commands.ts src/cli/commands
rg -n 'export const screens' src/tui/screens/index.ts
rg -n '^  id: "' src/tui/screens
rg -n 'registerTool|registerResource|registerPrompt' src/mcp
rg -n 'key: "' src/config/settings.ts
rg -no 'getCredential\("[^"]+"\)' src
rg -n 'CREATE TABLE|ALTER TABLE' src
ls specs
```

### Descriptions e registry

A definição de option é `OptionDefinition`; confira `Command`, `run`, `data` e `text` em `src/cli/registry.ts`. Para tool, leia a configuração de `registerTool` e as descriptions dos campos Zod.

```bash
bun -e '
import { root } from "./src/cli/commands.ts";
import { GLOBAL_OPTIONS } from "./src/cli/registry.ts";
let failed = false;
function check(entry, label) {
  if (typeof entry.description !== "string" || !entry.description.trim()) {
    console.error(`Missing description: ${label}`);
    failed = true;
  }
}
function visit(command, parent = "") {
  const path = [parent, command.name].filter(Boolean).join(" ");
  check(command, path);
  for (const option of command.options ?? []) check(option, `${path} ${option.name}`);
  for (const argument of command.arguments ?? []) check(argument, `${path} <${argument.name}>`);
  for (const child of command.subcommands ?? []) visit(child, path);
}
for (const option of GLOBAL_OPTIONS) check(option, option.name);
visit(root);
process.exitCode = failed ? 1 : 0;
'
rg -n 'description:|arguments:|options:|exitCodes:' src/cli
bun run opencli:check
```

```bash
rg -n 'registerTool|inputSchema|describe\(' src/mcp
```

### Exit codes

A tabela é `src/app/exit-codes.ts`; as funções de erro ficam em `src/app/errors.ts`, por exemplo `error.network`.

```bash
cat src/app/exit-codes.ts
rg -n 'process\.exit|exitCode\s*=|\bcode\s*:|new AppError|exitCodes:' src scripts
rg -n 'ExitCode|error\.(usage|config|credentials|network|notFound|permission|noTty|mcp|interrupted)' src
```

### Credenciais e canais de saída

Siga o valor desde `getCredential`. Apenas citar `mask` não comprova ausência do segredo.

```bash
rg -n 'getCredential|readVault|readSecret|reveal|masked' src
rg -n 'console\.(log|info|debug|error|warn)|stdout|stderr|JSON\.stringify|structuredContent|content:|throw ' src
rg -n 'credentials|reveal|masked|captureCharFrame|stderr|stdout' tests
```

### Stdout do MCP

Siga imports e callbacks desde `src/mcp/server.ts`. `console.log` em qualquer trecho alcançado pelo MCP pode contaminar o JSON-RPC. `console.error` usa stderr, mas também precisa ser conferido quanto a segredos.

```bash
rg -n 'console\.(log|info|debug)|process\.stdout|Bun\.stdout' src
rg -n '^import |import\(|registerTool|registerAll|startStdioServer' src/mcp src/cli
bun test tests/mcp.test.ts
```

### Cores da TUI

Cores de screens e componentes devem vir de `src/tui/theme.ts`; as sequências ANSI do CLI ficam em `src/cli/format.ts`. No tema `terminal`, cada cor sai de `RGBA.fromIndex`, `RGBA.defaultForeground` ou `RGBA.defaultBackground`.

```bash
rg -n '#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(' src/tui --glob '!theme.ts'
rg -n 'fg:|bg:|Color:|color:|theme\.' src/tui
rg -n 'RGBA\.(fromIndex|defaultForeground|defaultBackground)|#[0-9a-fA-F]{3,8}' src/tui/theme.ts
```

### Ações, clique e ícones da TUI

Cada elemento clicável usa `clickable` de `src/tui/pointer.ts`. Nenhum glifo de ícone fixo fora de `src/tui/icons.ts`; as screens usam `ctx.icons` e `withIcon`. Os tamanhos são os de `createTestRenderer`.

```bash
rg -n 'actions:|ScreenAction|keys: \[' src/tui
rg -n 'clickable|onMouseDown|onMouseOver|onMouseOut' src/tui
rg -n 'withIcon|ctx\.icons' src/tui
rg -n 'ctx\.layout|layout\(\)' src/tui
rg -n 'ctx\.(confirm|prompt|choose)|danger:|secret:|validate:' src/tui
rg -n 'watch\(\)|onPause|onResume|setInterval|setTimeout|motion' src/tui
rg -n 'createTestRenderer\(\{ width: (60|80|120)' tests
```

### Documentação e idioma

A conferência de docs é `bun run docs:check`. Leia strings, comentários, JSDoc e identificadores. Confira os nomes contra `SETTINGS_SCHEMA`, registry e catalog.

```bash
bun run docs:check
rg -n -i 'risco|decisão|evidência|critério|inventário|atrito|bloqueio|\bem\s+que\b|—' docs --glob '*.md'
rg -n '[À-ÿ]|\b(obter|salvar|arquivo|chave|valor|erro|saida|comando|credencial|nao|retorna|cria)\b' src scripts template tests --glob '*.ts'
```

### Encerrar sem editar

Não execute `bun run opencli` nesta revisão.

```bash
git status --short
git diff --stat
```

## Compatibilidade

Starter kit a partir da v0.12.0, com paleta de comandos em `Ctrl+K` e `:`,
diálogos `confirm`, `prompt` e `choose`, `ctx.layout()` com as faixas
`wide`, `medium` e `compact`, toasts, `Screen.watch()`, `onPause`/`onResume`
e a setting `tui.motion`. Tem o tema `terminal` em `tui.theme`, specs em
Markdown puro e sem command `spec`. Caminhos usados incluem `specs/`,
`src/cli/commands.ts`, `src/cli/registry.ts`, `src/app/exit-codes.ts`,
`src/app/errors.ts`, `src/config/credentials.ts`, `src/mcp/server.ts`,
`src/tui/theme.ts`, `src/tui/screens/index.ts`, `src/mcp/`, `tests/` e
`docs/cli.md`.
