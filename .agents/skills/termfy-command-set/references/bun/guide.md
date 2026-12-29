# termfy-command-set no kit Bun

Complementa o `SKILL.md`, o `naming.md` e o `checklist.md` com os caminhos,
as APIs e os comandos do `termfy-starter-kit-bun`. As seções seguem a ordem
da skill.

## Destinos

Crie `<resource>.ts` nas pastas existentes `src/cli/commands/`,
`src/mcp/tools/` e `src/tui/screens/`, conforme os modos solicitados.

O helper de atalho é `shortcutBadge(tecla, ctx.theme)`.

## Leia antes

- `src/cli/registry.ts`, `src/cli/commands.ts`, `src/cli/format.ts` e
  `template/command/example.ts`.
- `src/mcp/server.ts`, `src/mcp/tools/config.ts` e
  `template/tool/example.ts`.
- `src/tui/screen.ts`, `src/tui/components.ts`, `src/tui/screens/index.ts`
  e `template/screen/example.ts`.
- `tests/cli.test.ts`, `tests/mcp.test.ts`, `tests/tui.test.ts` e
  `tests/tui-list.test.ts`.

## Regras

2. Não faça a tool chamar `Command.run`.
3. Use `Command` para o agrupador e para cada subcommand. Use `error.usage`
   para entrada inválida e os demais atalhos de `src/app/errors.ts` para
   falhas previstas. Não chame `process.exit` nas funções compartilhadas.
4. `OptionDefinition.default` não preenche `ctx.options`.
5. Registre cada tool com `server.registerTool`, schema Zod e
   `.describe()` nos campos. Preencha `catalog.tools` com `name` e
   `description`. Converta `AppError` em `isError: true`.
7. `mount` retorna um Renderable síncrono do OpenTUI.
8. Teste CLI em subprocesso, MCP com `Client` e TUI com
   `createTestRenderer` e `mountTui`. Use `mockInput.pressKey` para a tecla
   e `mockMouse` para o clique da mesma ação.

## Passos

2. As operações compartilhadas ficam em módulo próprio sob `src/`. O schema
   de settings é `SETTINGS_SCHEMA`.
3. Crie `<resource>.ts` em `src/cli/commands/` usando
   `template/command/example.ts` como modelo. Acrescente o agrupador aos
   `subcommands` da raiz em `src/cli/commands.ts`.
4. Crie `<resource>.ts` em `src/mcp/tools/` usando
   `template/tool/example.ts`. Chame a função de registro em `registerAll`,
   em `src/mcp/server.ts`.
5. Crie `<resource>.ts` em `src/tui/screens/` usando
   `template/screen/example.ts`. Registre a screen em
   `src/tui/screens/index.ts`. Para aba inicial, acrescente o id aos
   valores de `tui.initialTab` em `src/config/settings.ts` e de `--tab` em
   `src/cli/commands/tui.ts`.
7. Os testes ficam sob `tests/`.
9. Rode `bun run opencli`, `bun test`, `bun run typecheck` e
   `bun run docs:check`.
10. Rode `bun run validate` após a atualização final.

## Nomes e contratos

- A forma dos objetos vem de `Command`, `Registrar` e `Screen`, declarados
  em `src/cli/registry.ts`, `src/mcp/server.ts` e `src/tui/screen.ts`.
- Use `ctx.options.limit`, `ctx.options.status` e `ctx.args`. Em MCP, Zod
  pode converter o contrato em números e enums validados.
- Não devolva `Response`, `Error` ou Renderable como `data`. A CLI monta
  `text` com `table`, `section` e `blocks` de `src/cli/format.ts`.
- Exit codes: `ExitCode.CREDENTIALS`, `ExitCode.CONFIG`,
  `ExitCode.NETWORK_OR_API` e `ExitCode.NOT_FOUND`. `error.network`
  conserva o status remoto nos `details`. Converta `AppError` em
  `isError: true`. Na screen, não deixe Promise rejeitada sem tratamento.

## Checklist

- CLI: o agrupador usa `Command`; a família é registrada em
  `src/cli/commands.ts`; testes em `tests/cli.test.ts` ou arquivos próprios
  sob `tests/`.
- MCP: `inputSchema` tem Zod e `.describe()` para cada campo;
  `catalog.tools` contém `name` e `description`; a função de registro é
  chamada por `registerAll` em `src/mcp/server.ts`; `mcp --list` e
  `Client.listTools()` mostram os mesmos nomes; `Client.callTool()` cobre
  sucesso, entrada inválida e falha prevista; testes seguem
  `tests/mcp.test.ts`.
- TUI: a screen está em `src/tui/screens/index.ts`; `createTestRenderer` e
  `mountTui` cobrem frame e navegação, conforme `tests/tui.test.ts` e
  `tests/tui-list.test.ts`.
- Encerramento: `bun run opencli` regenerou `docs/opencli.json`;
  `bun test`, `bun run typecheck` e `bun run docs:check` passaram;
  `bun run validate` passou após todas as alterações.

## Compatibilidade

Starter kit a partir da v0.12.0 (screen da família com `table`, `stateView`,
`ctx.confirm`, `ctx.prompt`, `ctx.layout()` e paleta de comandos; specs em
Markdown puro, sem command `spec`). Referências existentes em
`src/cli/registry.ts`, `src/cli/commands.ts`, `src/mcp/server.ts`,
`src/tui/screen.ts`, `src/tui/components.ts`, `src/tui/screens/index.ts`,
`src/config/settings.ts`, `src/cli/commands/tui.ts`,
`template/command/example.ts`, `template/tool/example.ts`,
`template/screen/example.ts`, `tests/cli.test.ts`, `tests/mcp.test.ts`,
`tests/tui.test.ts` e `tests/tui-list.test.ts`. Os módulos por recurso
são criados nas pastas existentes durante a implementação.
