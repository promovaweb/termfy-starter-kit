# Arquitetura

```text
src/
  main.ts                 entry point: decide TUI, CLI ou help
  app/
    manifest.ts           identidade do binário (name, version, author, links)
    exit-codes.ts         tabela de exit codes
    errors.ts             AppError e atalhos error.*
  cli/
    index.ts              runCli(argv): parse, options globais, envelope JSON
    registry.ts           tipos Command, OptionDefinition, Context, Result
    parser.ts             argv → command, arguments e options
    help.ts               renderização do --help a partir do registry
    opencli.ts            descrição OpenCLI a partir do registry
    format.ts             cores, tabelas e seções da saída de texto
    input.ts              leitura de segredos e confirmações
    commands.ts           raiz da árvore de commands
    commands/             um arquivo por command
  config/
    paths.ts              ~/.<bin>/ e variáveis de ambiente
    settings.ts           settings.toml, SETTINGS_SCHEMA e migração do JSON legado
    toml.ts               leitura e escrita de TOML
    crypto.ts             AES-256-GCM e master key
    credentials.ts        cofre cifrado
  auth/
    store.ts              entradas @auth/ no cofre, com trava de escrita
    users.ts              usuários (argon2id) e sessões assinadas
    tokens.ts             tokens de API, guardados como SHA-256
    limiter.ts            limitador de tentativas em memória
    oauth/                servidor OAuth 2.1: metadados, registro, PKCE, tokens
  server/
    index.ts              startServer: roteia app, API, MCP, OAuth e /healthz
    http.ts               respostas, erros, cookies, CORS e CSRF
    principal.ts          quem chama: sessão, token de API ou OAuth, e escopo
    api.ts                rotas de /api/v1
    openapi.ts            descrição OpenAPI gerada das rotas e das tools
    mcp-http.ts           /mcp por Streamable HTTP sem sessão
    tool-bridge.ts        chama as tools MCP em memória para a API
    web.ts, web-embed.ts  app compilado embutido no binário
    status.ts             estado do servidor para server status e server_status
    connect.ts            checagens de conectividade pública para server connect
  web/                    app React (Tailwind, Radix, motion) servido por serve
  mcp/
    server.ts             McpServer, stdio e catalog para `mcp --list`
    tools/                uma função de registro por grupo de tools
    resources/            resources e templates
    prompts.ts            prompts
  tui/
    index.ts              shell: aba ativa, foco, paleta, status bar, watch, pausa
    overlays.ts           diálogos, paleta de comandos, help e toasts
    pointer.ts            clickable: clique, hover e ponteiro de mão
    spacing.ts            tokens de margem, padding e gaps por faixa
    theme.ts              cores herdadas do terminal
    icons.ts              conjuntos de ícones nerd, unicode e ascii
    screen.ts             contrato Screen e ScreenContext
    components.ts         panel, table, listPanel, stateView, spinner, link
    overlays.ts           confirm, prompt, choose, secret, paleta, help, toasts
    screens/              uma aba por arquivo: overview, settings,
                          credentials, docs, about, server e access
  skill/
    index.ts              docs/ embutida + referência gerada do registry
docs/                     documentação do binário; entra no --skill
template/                 stubs de command, screen, tool e banco SQLite opcional
.agents/skills/           skills do framework Termfy, instaladas via npx skills
scripts/                  build, init e checks
tests/                    bun test
```

## Fluxo de execução

1. `main.ts` lê `argv`. Sem argumentos e com TTY, chama `runCli(["tui"])`.
   Sem TTY, imprime o help e sai com 2. Com argumentos, passa adiante.
2. `parser.ts` caminha pela árvore do registry, separa options e arguments e
   valida contra as definições. Falhas viram `AppError(2)`.
3. `index.ts` trata `--version`, `--opencli`, `--skill` e `--help`. Depois
   chama `run(ctx)` do command.
4. O command devolve `{ data, text }`. `index.ts` imprime texto ou o
   envelope JSON e devolve o exit code.
5. `main.ts` encerra o processo com esse code.

`mcp`, `serve` e `tui` são commands como os demais; eles só não devolvem
antes de o transporte, o servidor ou o renderer fechar.

## Regras de dependência

- `app/` não importa de nenhuma outra camada.
- `config/` importa só de `app/`.
- `cli/`, `mcp/` e `tui/` importam de `app/` e `config/`. `mcp/` e `tui/`
  podem reutilizar funções de `cli/commands/*` que coletam dados (como
  `aboutData`). Fora do command `tui`, `cli/` não importa de `tui/`.
- `skill/` importa de `cli/registry.ts` para gerar a referência.
- `auth/` importa só de `app/` e `config/`. `server/` importa de `auth/`,
  `mcp/` (o mesmo `createServer()` atende stdio, HTTP e a API) e das funções
  de coleta de `cli/commands/*`. `web/` não importa nada de `src/`: fala com o
  binário só pela API HTTP, com os tipos de `server/api-types.ts`.

## Idioma do código

Todo o código é em inglês: nomes de arquivos, identificadores, comentários,
mensagens do binário, commands, options, keys e campos do `--json`. A
documentação em `docs/`, o `README.md`, o `AGENTS.md` e as skills são em
português do Brasil com os termos técnicos em inglês.

## Build

`bun run build` compila `src/main.ts` em `dist/<bin>` para a plataforma atual
com `bun build --compile`. `bun run build:all` gera linux-x64, linux-arm64,
darwin-x64, darwin-arm64 e windows-x64. O OpenTUI embute a biblioteca nativa
no executável; o `docs/` entra como texto; o `package.json` entra como JSON.
`bun run build` roda antes `bun run web:build`, que gera `dist/web`; uma macro
embute esse build no executável. Sem `dist/web`, o binário serve as fontes de
`src/web/` pelo bundler do Bun, como em `bun run web:dev`.
