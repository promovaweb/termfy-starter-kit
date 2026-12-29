# termfy-mcp no kit Go

Complementa o `SKILL.md` e as referências da skill com os caminhos, as APIs
e os comandos do `termfy-starter-kit-go`, que usa o MCP Go SDK
(`github.com/modelcontextprotocol/go-sdk/mcp`). As seções seguem a ordem da
skill.

## Leia antes

- `internal/mcpserver/server.go`, `internal/mcpserver/tools_base.go`,
  `internal/mcpserver/tools_config.go`, `internal/mcpserver/tools_doctor.go`,
  `internal/mcpserver/resources.go` e `internal/mcpserver/prompts.go`.
- `template/tool/example.go` para um exemplo com `mcp.AddTool` tipado.

## Regras

1. Não use `fmt.Print`, `fmt.Println`, `fmt.Printf` nem escreva em
   `os.Stdout` em código alcançado pelo servidor MCP.
2. Declare `inputSchema` (JSON Schema com `description` em cada propriedade)
   e `outputSchema` para respostas estruturadas, ou use structs com tags
   `json` e `jsonschema` com `mcp.AddTool`.
3. Tools que consomem APIs leem o segredo com `config.GetCredential(name)`.
4. O catálogo de `mcp --list` nasce das mesmas declarações em
   `buildToolDefs` (`internal/mcpserver/server.go`), via `DescribeServer()`.

## Passos

1. Copie `template/tool/example.go` (ou siga `internal/mcpserver/tools_config.go`)
   para `internal/mcpserver/tools_<grupo>.go`, removendo a build tag
   `//go:build termfytemplate`.
2. Reutilize funções de `internal/config/` e os coletores injetados por
   `mcpserver.Providers`.
3. Acrescente o grupo de `toolDef` em `buildToolDefs`
   (`internal/mcpserver/server.go`), para que tanto `NewServer` quanto
   `DescribeServer` (`mcp --list`) exponham as mesmas tools.
4. Teste em memória (`mcp.NewInMemoryTransports`) em
   `internal/mcpserver/mcpserver_test.go` e por stdio compilado
   (`&mcp.CommandTransport`) em `internal/mcpserver/integration_test.go`.
   Para conferência manual, rode:

   ```bash
   npx @modelcontextprotocol/inspector go run . mcp
   ```

5. Rode `make validate`, também ao concluir o escopo inteiro.
6. Se a `LongDescription` do comando `mcp`, em
   `internal/cli/commands/mcp.go`, citar tools pelo nome, inclua a nova. No
   kit atual ela remete ao `mcp --list` e não muda.

## Contrato de tool

No kit Go, cada tool interna é uma `toolDef` em `internal/mcpserver/`:

```go
package mcpserver

import (
    "context"
    "encoding/json"

    "github.com/modelcontextprotocol/go-sdk/mcp"
)

const itemsInputSchema = `{"type":"object","properties":{"limit":{"type":"integer","minimum":1,"maximum":50,"description":"Maximum number of items. Default 10."}},"additionalProperties":false}`

const itemsOutputSchema = `{"type":"object","properties":{"items":{"type":"array","items":{"type":"string"}}},"required":["items"]}`

func itemsToolDefs() []toolDef {
    return []toolDef{
        {
            name:               "items_list",
            title:              "List items",
            catalogDescription: "Lists available items up to the requested limit.",
            description:        "Use when the user asks to list items. Returns up to 50 item names.",
            inputSchema:        itemsInputSchema,
            outputSchema:       itemsOutputSchema,
            handler: func(ctx context.Context, args json.RawMessage) (*mcp.CallToolResult, error) {
                if err := ctx.Err(); err != nil {
                    return errorResult("Operation cancelled."), nil
                }
                var input struct {
                    Limit int `json:"limit"`
                }
                if err := json.Unmarshal(args, &input); err != nil {
                    return errorResult("Invalid arguments."), nil
                }
                limit := input.Limit
                if limit <= 0 {
                    limit = 10
                }
                if limit > 50 {
                    return errorResult("limit must be between 1 and 50."), nil
                }
                return structuredResult(map[string]any{"items": []string{"alpha"}}, false)
            },
        },
    }
}
```

- `structuredResult(data, false)` preenche `Content` (JSON formatado) e
  `StructuredContent` com a mesma carga.
- `errorResult(message)` devolve `IsError: true` sem vazar stack trace nem
  detalhes internos. Não devolva `err.Error()` bruto sem revisão.
- Toda `toolDef` declara o campo `annotations`. Tool que só lê usa
  `annotations: readOnly()`. Tool que grava usa
  `&mcp.ToolAnnotations{IdempotentHint: true}` quando repetir não muda o
  resultado, e `DestructiveHint` (ponteiro para `bool`) quando apaga dados.
  Sem `annotations`, a tool conta como escrita, e o modo web exige `write`.
  O campo existe a partir da v0.2.1. Em projeto criado de versão anterior,
  leve essa mudança de `internal/mcpserver/server.go` antes de criar uma tool
  que grava: ali, toda tool sai como somente leitura.

## Resources e prompts

- O scheme vem de `app.GetManifest().Bin`, como em
  `internal/mcpserver/resources.go`.
- Resources fixos e templates são registrados em `registerResources` e
  espelhados em `resourceCatalog()` para `mcp --list`.
- A conclusão de variáveis de template (como `{topic}` em
  `<bin>://skill/{topic}`) fica em `completionHandler`
  (`internal/mcpserver/server.go`).
- Prompts entram em `internal/mcpserver/prompts.go` por `registerPrompts` e
  são listados no `Catalog` de `DescribeServer()`.

## Paginação

Limite páginas a um teto fixo (por exemplo, 50 itens), aceite um `cursor`
opaco ou offset decimal validado e devolva `nextCursor` (`nil` quando não
houver mais itens).

## Stdio e ciclo de vida

`RunStdio` (`internal/mcpserver/server.go`) captura `SIGINT` e `SIGTERM`
com `signal.NotifyContext`, imprime o aviso de inicialização em `stderr` e
executa `NewServer(p).Run(ctx, &mcp.StdioTransport{})`. Ao receber EOF em
`stdin` ou sinal de encerramento, o processo encerra com código 0.

Qualquer `fmt.Println` alcançado pelo handler corrompe o fluxo JSON-RPC em
`stdout`. Diagnósticos vão sempre para `stderr`.

## Testes

- Transporte em memória: `mcp.NewInMemoryTransports()` com `mcp.NewClient`
  e `mcpserver.NewServer(stubProviders())`, como em
  `internal/mcpserver/mcpserver_test.go`.
- Transporte stdio contra o binário compilado: `&mcp.CommandTransport` com
  `<BIN>_HOME` apontando para `t.TempDir()`, como em
  `internal/mcpserver/integration_test.go`.
- Conferência de pureza de `stdout` e encerramento em EOF: leitura linha a
  linha de `stdout` validando JSON-RPC 2.0, seguida de fechamento de
  `stdin`.

### Inspector

```bash
npx @modelcontextprotocol/inspector go run . mcp
```

## Diagnóstico

- Tool presente no código mas ausente no cliente: confira se o grupo foi
  anexado em `buildToolDefs` (`internal/mcpserver/server.go`).
- Divergência entre `mcp --list` e descoberta MCP: rode
  `go test ./internal/mcpserver/...` e confira `TestCatalogMatchesDiscovery`.

## Compatibilidade

Starter kit Go a partir da v0.1.0, com
`github.com/modelcontextprotocol/go-sdk` v1.9.1 (ver `go.mod`), specs em
Markdown puro e sem command `spec`. Caminhos citados:
`internal/mcpserver/server.go`, `internal/mcpserver/tools_base.go`,
`internal/mcpserver/tools_config.go`, `internal/mcpserver/tools_doctor.go`,
`internal/mcpserver/resources.go`, `internal/mcpserver/prompts.go`,
`template/tool/example.go`, `internal/mcpserver/mcpserver_test.go`,
`internal/mcpserver/integration_test.go`, `docs/mcp.md` e
`internal/cli/commands/mcp.go`.
