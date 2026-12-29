# termfy-mcp-client no kit Bun

Complementa o `SKILL.md`, o `clients.md` e o `troubleshooting.md` com os
caminhos e os comandos do `termfy-starter-kit-bun`. As seções seguem a ordem
da skill.

## Leia antes

- `package.json` para a identidade.
- `src/main.ts` e `src/mcp/server.ts` se a conexão usar o modo de
  desenvolvimento.

## Regras

4. O binário lê seu cofre com `getCredential()`.

## Passos

2. Em desenvolvimento, use `bun run src/main.ts --version` na raiz do
   projeto; confira Bun e o caminho absoluto do entry point.
6. Em desenvolvimento, use
   `npx @modelcontextprotocol/inspector bun run src/main.ts mcp` na raiz do
   projeto.

## Configuração por cliente

O build local usado no lugar de `/absolute/path/mycli` é gerado por
`bun run build`.

## Desenvolvimento

Na raiz do projeto, o processo equivalente é `bun run src/main.ts mcp`.
Clientes podem iniciar em outro diretório. Use o caminho absoluto tanto do
Bun quanto do entry point; assim a execução não depende do diretório do
cliente. Descubra os caminhos na máquina, sem copiar os placeholders.

Nos blocos Claude Code, Cursor e Gemini CLI, substitua apenas `command` e
`args` pelos campos abaixo, mantendo o restante da entrada:

```json
{
  "command": "/absolute/path/bun",
  "args": ["run", "/absolute/path/project/src/main.ts", "mcp"]
}
```

No Codex, dentro da mesma tabela:

```toml
command = "/absolute/path/bun"
args = ["run", "/absolute/path/project/src/main.ts", "mcp"]
```

No OpenCode, substitua o array `command` na entrada da versão escolhida:

```json
{
  "command": ["/absolute/path/bun", "run", "/absolute/path/project/src/main.ts", "mcp"]
}
```

O Claude Code também aceita o registro direto em desenvolvimento:

```bash
claude mcp add mycli -- /absolute/path/bun run /absolute/path/project/src/main.ts mcp
```

Use apenas uma entrada por nome e escopo; alterne entre publicado e local
substituindo a entrada existente. O binário compilado não precisa de Bun
na máquina do cliente.

## Diagnóstico

- Em desenvolvimento, confira Bun e o caminho absoluto do entry point. Não
  use uma única string `bun run src/main.ts mcp` como `command`.
- Em stdout fora do protocolo, procure `console.log` e confira
  `src/mcp/server.ts` se a falha vier do servidor local.
- Na versão do protocolo, confira a dependência `@modelcontextprotocol/sdk`
  em `package.json` no desenvolvimento.

## Compatibilidade

Starter kit a partir da v0.9.0. Caminhos do binário citados:
`package.json`, `docs/mcp.md`, `docs/configuration.md`, `docs/cli.md`,
`src/main.ts` e `src/mcp/server.ts`. Os arquivos de clientes na referência
pertencem às instalações dos clientes e são criados durante a configuração;
não são arquivos do starter kit. Confirme o schema da versão de cada cliente.
