# MCP

`{{bin}} mcp` transforma o processo em um servidor Model Context Protocol
sobre stdio. Nada mais é escrito em stdout; diagnósticos vão para stderr.

## MCP por HTTP

Além do stdio, `{{bin}} serve` expõe as mesmas tools, resources e prompts
em `/mcp`, por Streamable HTTP, com token de API ou OAuth. É assim que o
ChatGPT e o claude.ai se conectam. Tools sem `readOnlyHint: true` exigem o
escopo `write`. O tópico `web` descreve a conexão e o OAuth.

## Configuração nos clientes

Substitua `/absolute/path/{{bin}}` pelo caminho completo do binário
compilado. O template não grava configurações dos clientes automaticamente.
Para desenvolvimento, use o caminho completo do Bun em `command` e
`["run", "/absolute/path/project/src/main.ts", "mcp"]` em `args`.

### Claude Code

No projeto, use `.mcp.json`:

```json
{ "mcpServers": { "{{bin}}": { "command": "/absolute/path/{{bin}}", "args": ["mcp"] } } }
```

Também pode registrar com
`claude mcp add --scope project {{bin}} -- /absolute/path/{{bin}} mcp`.

### Codex

No projeto confiável, use `.codex/config.toml`:

```toml
[mcp_servers.{{bin}}]
command = "/absolute/path/{{bin}}"
args = ["mcp"]
```

### Antigravity CLI

No projeto, crie a pasta `.agents/plugins/{{bin}}/` com estes dois arquivos.
O `plugin.json` identifica o plugin:

```json
{ "name": "{{bin}}" }
```

O `mcp_config.json` configura o servidor:

```json
{
  "mcpServers": {
    "{{bin}}": { "command": "/absolute/path/{{bin}}", "args": ["mcp"] }
  }
}
```

O agy descobre plugins em `.agents/plugins/`. Um `.mcp.json` solto na
raiz não configura o agy. Confira se o plugin está habilitado no cliente.
Como alternativa global, rode `agy mcp add {{bin}} /absolute/path/{{bin}} mcp`
ou acrescente o mesmo objeto `mcpServers` em
`~/.gemini/config/mcp_config.json`. Preserve as entradas existentes.
Use o caminho completo do executável e escolha um escopo para evitar
registrar o mesmo servidor duas vezes.

Ao configurar o projeto para os três agentes, mantenha os mesmos nomes,
commands, arguments e variáveis em `.mcp.json`, `.codex/config.toml`
e no plugin. Rode `bun run agents:check` quando o projeto oferecer o
script; ele faz parte de `bun run validate` no starter kit atualizado.
Depois, confirme a conexão e chame a tool `skill` no cliente.

## Tools

| Tool | Entrada | Saída |
| --- | --- | --- |
| `doctor` | nenhuma | `{ checks, ok }`; `isError: true` se houver `fail` |
| `about` | nenhuma | identity, runtime, platform, data directory e credits |
| `exit_codes` | nenhuma | tabela de exit codes |
| `skill` | `topic?` (`cli`, `tui`, `mcp`, `web`, `config`, `exit-codes`, `reference`) | documentação em Markdown |
| `config_list` | nenhuma | keys de settings.toml em vigor e o schema |
| `config_get` | `key` | valor da key; `isError` quando não existe |
| `credentials_status` | nenhuma | file, master key source, count e names |
| `server_status` | nenhuma | host, port, URL pública, URL do MCP, se o modo web responde e contagens de usuários, tokens e clientes OAuth |

Nenhuma tool devolve o valor de uma credencial, e nenhuma tool grava. Escrita
continua no CLI, onde há confirmação humana.

## Resources

| URI | Conteúdo |
| --- | --- |
| `{{bin}}://about` | identity em JSON |
| `{{bin}}://exit-codes` | exit codes em JSON |
| `{{bin}}://skill` | documentação completa em Markdown |
| `{{bin}}://skill/{topic}` | uma seção; o template lista os topics |

## Prompts

| Prompt | Arguments | Função |
| --- | --- | --- |
| `operate` | `task` | instrui o agente a ler `skill cli` e executar a task pelo CLI com `--json` |

## Listar sem iniciar

```bash
{{bin}} mcp --list
{{bin}} mcp --list --json
```

## Testar

```bash
npx @modelcontextprotocol/inspector {{bin}} mcp
```

O Inspector abre uma página local para chamar tools, ler resources e
inspecionar as mensagens JSON-RPC.

## Como adicionar uma tool

1. Copie `template/tool/example.ts` para `src/mcp/tools/<name>.ts`.
2. Declare `inputSchema` com Zod e descreva cada campo com `.describe()`. A
   description da tool diz quando usar e o que ela devolve.
3. Devolva `content` em texto e, quando a saída for estruturada,
   `structuredContent` com o mesmo objeto.
4. Acrescente a tool ao `catalog.tools` para que `mcp --list` a enxergue.
5. Registre a função em `registerAll` em `src/mcp/server.ts`.
6. Teste com o Inspector e com `bun test`.

Nomes de tools usam `snake_case`. Tools que gravam ou chamam APIs externas
precisam dizer isso na description e nunca devem ecoar segredos na resposta.

A tool `doctor` usa a mesma coleta do command CLI: confere runtime, terminal,
permissões da pasta, settings, origem da chave e leitura do cofre. Não grava
arquivos e não retorna valores de credenciais. Cada check traz `name`,
`status` (`ok`, `warn` ou `fail`) e `detail`.
