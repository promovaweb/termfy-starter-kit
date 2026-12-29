# termfy-mcp-client no kit Go

Complementa o `SKILL.md`, o `clients.md` e o `troubleshooting.md` com os
caminhos e os comandos do `termfy-starter-kit-go`. As seções seguem a ordem
da skill.

## Leia antes

- `termfy.toml` para a identidade.
- `main.go` e `internal/mcpserver/server.go` se a conexão usar o modo de
  desenvolvimento.

## Regras

1. O binário lê seu cofre com `config.GetCredential()`.

## Passos

1. Em desenvolvimento, use `go run . --version` na raiz do projeto; confira
   o binário `go` e o diretório do repositório.
2. Em desenvolvimento, use
   `npx @modelcontextprotocol/inspector go run . mcp` na raiz do projeto ou
   aponte para o binário compilado `dist/<bin>`.

## Configuração por cliente

O build local usado no lugar de `/absolute/path/mycli` é gerado por
`make build` em `dist/<bin>`.

## Desenvolvimento

Em Go, prefira compilar com `make build` e apontar o cliente MCP para
`/absolute/path/project/dist/<bin>` com `args: ["mcp"]`. Isso evita depender
do diretório atual do cliente e acelera a inicialização do processo.

Quando precisar rodar direto com `go run` durante o desenvolvimento, use o
caminho absoluto do `go` e passe `-C /absolute/path/project` antes do ponto,
para o comando funcionar a partir de qualquer diretório. Descubra os caminhos
na máquina, sem copiar os placeholders.

Nos blocos Claude Code, Cursor e Gemini CLI, substitua apenas `command` e
`args` pelos campos abaixo, mantendo o restante da entrada:

```json
{
  "command": "/absolute/path/go",
  "args": ["run", "-C", "/absolute/path/project", ".", "mcp"]
}
```

No Codex, dentro da mesma tabela:

```toml
command = "/absolute/path/go"
args = ["run", "-C", "/absolute/path/project", ".", "mcp"]
```

No OpenCode, substitua o array `command` na entrada da versão escolhida:

```json
{
  "command": ["/absolute/path/go", "run", "-C", "/absolute/path/project", ".", "mcp"]
}
```

O Claude Code também aceita o registro direto em desenvolvimento:

```bash
claude mcp add mycli -- /absolute/path/go run -C /absolute/path/project . mcp
```

Use apenas uma entrada por nome e escopo; alterne entre publicado e local
substituindo a entrada existente. O binário compilado (`CGO_ENABLED=0`) não
precisa de Go instalado na máquina do cliente.

## Diagnóstico

- Em desenvolvimento, confira o caminho absoluto do `go` e o argumento `-C`
  apontando para a raiz onde está o `go.mod`. Não passe uma string única
  `go run . mcp` como `command`.
- Em stdout fora do protocolo, procure `fmt.Print`, `fmt.Println`,
  `fmt.Printf` ou escrita em `os.Stdout` e confira
  `internal/mcpserver/server.go`.
- Na versão do protocolo, confira a dependência
  `github.com/modelcontextprotocol/go-sdk` em `go.mod`.

## Compatibilidade

Starter kit Go a partir da v0.1.0. Caminhos do binário citados:
`termfy.toml`, `go.mod`, `docs/mcp.md`, `docs/configuration.md`,
`docs/cli.md`, `main.go` e `internal/mcpserver/server.go`. Os arquivos de
clientes na referência pertencem às instalações dos clientes e são criados
durante a configuração; não são arquivos do starter kit. Confirme o schema
da versão de cada cliente.
