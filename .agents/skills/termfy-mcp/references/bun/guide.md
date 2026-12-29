# termfy-mcp no kit Bun

Complementa o `SKILL.md` e as referências da skill com os caminhos, as APIs
e os comandos do `termfy-starter-kit-bun`, que usa o MCP TypeScript SDK e o
Zod. As seções seguem a ordem da skill.

## Leia antes

- `src/mcp/server.ts`, `src/mcp/tools/base.ts`, `src/mcp/resources/base.ts`
  e `src/mcp/prompts.ts`.
- [mcp-sdk/server.md](mcp-sdk/server.md): API do `McpServer` (v1.x do SDK),
  cópia de terceiros com [as demais páginas do SDK](mcp-sdk/README.md).
- [Receitas](examples/README.md): código executável para adaptar.

## Regras

1. Não use `console.log` em código alcançado pelo servidor.
2. `inputSchema` em Zod com `.describe()` em cada campo.
4. Tools que consomem APIs leem o valor com `getCredential(name)`.
6. O catálogo é `catalog.tools`, em `src/mcp/server.ts`.

## Passos

2. Copie `template/tool/example.ts` para `src/mcp/tools/<grupo>.ts` e
   ajuste os imports.
3. Selecione uma receita em [examples/README.md](examples/README.md).
   Reutilize funções de `src/config/` e coletores do CLI.
4. Registre a função em `registerAll` (`src/mcp/server.ts`).
5. Teste com o `Client` do SDK em `tests/mcp.test.ts` e, manualmente, com
   `npx @modelcontextprotocol/inspector bun run src/main.ts mcp`.
6. Rode `bun run validate`, também ao concluir o escopo inteiro.
7. Se a `longDescription` do comando `mcp`, em `src/cli/commands/mcp.ts`,
   citar tools pelo nome, inclua a nova. No kit atual ela remete ao
   `mcp --list` e não muda.

## Contrato de tool

- Use a mesma constante de descrição no registro e em `catalog.tools`.
  Registre cada função em `registerAll`, dentro de `src/mcp/server.ts`.
- Use Zod 4 da instalação do projeto e `.describe()` em cada campo. Prefira
  `z.enum` a uma string sem restrição.
- A receita [tasks-tools.ts](examples/tasks-tools.ts) inclui paginação,
  schema de saída, anotações e consulta cancelável.
- No SDK 1.32.2, `McpServer` captura várias falhas de `tools/call`, como
  entrada inválida, nome desconhecido e exceção do handler, e cria um
  resultado com `isError: true`. A mensagem original pode aparecer no texto
  retornado. Não envie `error.message` sem revisão.

## Resources e prompts

- O scheme vem de `manifest.bin`, como em `src/mcp/resources/base.ts`.
- A receita [resources-prompts.ts](examples/resources-prompts.ts) retorna um
  guia Markdown sem acessar o disco.
- Não envie um `Buffer` como texto.
- O template é `ResourceTemplate`; tópico desconhecido usa `McpError`.
- Prompts entram por `registerPrompt`; não transfira o schema numérico de
  uma tool para `argsSchema`.
- Registre resources e prompts no mesmo `Registrar` usado pelo produto.

## Paginação

A receita [tasks-tools.ts](examples/tasks-tools.ts) recebe uma lista local
estável, limita páginas a 50 itens e usa um offset decimal como cursor.

## Stdio e ciclo de vida

Um `console.log` no client HTTP também corrompe a conversa.

### Limites da implementação atual

`startStdioServer` conecta `StdioServerTransport` e aguarda fechamento ou
fim de stdin. No checkout consultado, atribui `transport.onclose` depois de
`server.connect` e não possui um gerenciador geral de cleanup por handler.
Não use essa atribuição como receita para novos transports: sobrescrever
callbacks pode interferir no gerenciamento feito pelo SDK.

Para estender o ciclo de vida, revise os callbacks do servidor e do
transporte juntos. Teste EOF, desconexão durante operação e encerramento
repetido. Cada conexão deve ter seu próprio servidor quando houver estado
por sessão. O servidor de exemplo é isolado e não substitui o bootstrap
completo do produto.

## Testes

- O transporte em memória é `InMemoryTransport`, entre `Client` e
  `McpServer`.
- As receitas estão em [recipes.test.ts](examples/recipes.test.ts). O teste
  stdio inicia `stdio-server.ts` com Node, portanto não afirma validar
  `src/main.ts`, Bun nem executáveis publicados.
- Para testes do binário, use uma pasta temporária em `HOME_VARIABLE`.
- No subprocesso, use `stderr: "pipe"`; não use `stderr: "ignore"` como
  padrão de investigação.

### Comando do Hub

Na raiz do Hub, execute `npm run validar:termfy-mcp`. O script copia
receitas para uma pasta temporária em `termfy-starter-kit-bun/template/`,
compila com o TypeScript instalado no kit e executa os testes com Node.js.
A pasta é removida mesmo após falha. Não instala pacotes nem acessa
serviços externos.

### Inspector

```bash
npx @modelcontextprotocol/inspector bun run src/main.ts mcp
```

## Diagnóstico

- Use as [receitas de teste](examples/README.md) para separar defeito de
  handler, transporte e configuração do cliente.
- Tool que aparece no código, mas não no cliente: confira `registerAll`.

## Compatibilidade

Conferência realizada em 10/11/2026 no checkout do starter kit 0.8.0:
`@modelcontextprotocol/sdk` 1.32.2 e Zod 4.6.7. Os exemplos usam imports do
SDK 1.x com sufixo `.js` e foram executados com Node.js 26.8.1 pelo Hub.
O produto continua usando Bun; executar receitas em Node não valida o
binário compilado nem substitui a suíte do starter kit.

Na ordem de consulta, leia `package.json`, lock e versões instaladas e
confira `src/mcp/`, `template/tool/example.ts` e `tests/mcp.test.ts`. A
faixa `^1.32.2` permite atualizações; não garante a versão resolvida.

| Fonte | Consulta |
| --- | --- |
| [TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) | Releases, organização do SDK e migrações |

As cópias em `mcp-sdk/` e `../mcp-spec/` são material de terceiros
preservado.

Starter kit a partir da v0.9.0 (specs em Markdown puro, sem command
`spec`), SDK instalado 1.32.2 e Zod 4.6.7, conferidos em
10/11/2026. O Hub executa receitas com Node.js; o produto usa Bun.
Caminhos citados: `src/mcp/server.ts`, `src/mcp/tools/`,
`src/mcp/resources/`, `src/mcp/prompts.ts`, `template/tool/example.ts`,
`tests/mcp.test.ts`, `docs/mcp.md` e `src/cli/commands/mcp.ts`.
