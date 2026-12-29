# termfy-test no kit Bun

Complementa o `SKILL.md`, o `patterns.md` e o `coverage.md` com os
caminhos, as APIs e os comandos do `termfy-starter-kit-bun`. As seções
seguem a ordem da skill. O código copiável está em
[patterns.md](patterns.md).

O helper de atalho citado na introdução é `shortcutBadge(tecla, ctx.theme)`.

## Leia antes

- `tests/cli.test.ts`, `tests/mcp.test.ts`, `tests/tui.test.ts` ou
  `tests/config.test.ts`, conforme a área.

## Regras

1. Os testes ficam em `tests/` e rodam com `bun test`.
2. Rode a CLI em subprocesso com `Bun.spawn`, `src/main.ts`,
   `HOME_VARIABLE` apontando para uma pasta temporária e `NO_COLOR=1`.
3. Use `ExitCode` de `src/app/exit-codes.ts`. Teste o contrato público de
   `Command.run`.
4. Use `Client` e `StdioClientTransport` do SDK para MCP via stdio.
5. Monte a TUI com `createTestRenderer` e `mountTui`. Pressione teclas por
   `mockInput.pressKey` e setas por `mockInput.pressArrow("down")`, renderize
   novamente e confira `captureCharFrame`. Ao acrescentar uma aba, confira os
   testes que percorrem todas elas.
6. Remova `MASTER_KEY_VARIABLE` do ambiente do subprocesso. Testes de config
   e TUI restauram as variáveis do processo no `finally`.
7. Casos que mudam `process.env` não rodam com `test.concurrent`.

## Passos

4. Rode os arquivos alterados, por exemplo `bun test tests/cli.test.ts`.
   Depois rode `bun run typecheck` e `bun test`.
5. Rode `bun run validate`.

## Cobertura

- Command: `ExitCode.USAGE` para entrada inválida; `error.network`
  produzindo `ExitCode.NETWORK_OR_API`.
- Tool MCP: presença em `listTools` e chamada por `Client.callTool`;
  entrada inválida rejeitada pelo schema de `registerTool`.
- Screen: para `listPanel`, consulte `tests/tui-list.test.ts`. Cada
  `ScreenAction` recebe a tecla com `mockInput.pressKey` e o clique com
  `setup.mockMouse`.
- Configuração: padrões de `SETTINGS_SCHEMA`; `getCredential` para nome
  existente e ausente.
- Fechamento: `bun run typecheck`, `bun test` e `bun run validate`.

## Compatibilidade

Starter kit a partir da v0.12.0, com paleta de comandos, diálogos
`confirm`/`prompt`/`choose`, `ctx.layout()` com as faixas `wide`, `medium` e
`compact`, `Screen.watch()`, `onPause`/`onResume` e o tema `terminal` em
`tui.theme`. Specs em Markdown puro e sem command `spec`. Caminhos usados
incluem `specs/`,
`src/main.ts`, `src/cli/registry.ts`, `src/app/exit-codes.ts`,
`src/config/paths.ts`, `src/config/settings.ts`, `src/config/credentials.ts`,
`src/mcp/server.ts`, `src/tui/index.ts`, `src/tui/components.ts` e `tests/`.
