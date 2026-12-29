# termfy-cli no kit Go

Complementa o `SKILL.md` e as referências da skill com os caminhos, as APIs
e os comandos do `termfy-starter-kit-go`. As seções seguem a ordem da skill.

## Leia antes

- `internal/cli/registry.go` (tipos) e `internal/cli/commands/config.go`
  (exemplo completo com subcomandos).

## Regras que não mudam

1. O erro de aplicação é `*app.Error`, criado por `app.ErrUsage`,
   `app.ErrConfig`, `app.ErrCredentials`, `app.ErrNetwork`,
   `app.ErrNotFound` e `app.ErrPermission`. Nunca chame `os.Exit` dentro de
   um comando.
2. Leia segredos com `cli.ReadSecret(label, ctx.Stdin, ctx.StderrRaw)` ou
   `--stdin` e grave com `config.SetCredential()`. Para consumir uma API, chame
   `config.GetCredential(name)`.
3. Progresso e avisos vão para `ctx.Stderr`.
4. A verificação de ambiente fica em `internal/cli/commands/doctor.go`.

## Passos

1. Copie `template/command/example.go` para `internal/cli/commands/<name>.go`,
   remova a linha `//go:build termfytemplate` e altere `package command`
   para `package commands`.
2. Registre o comando no slice `Subcommands` de `Root()` em
   `internal/cli/commands/root.go`.
3. Escreva ou ajuste testes em `internal/cli/commands/cli_test.go`
   (subprocesso real) e, para lógica pura, em um arquivo `<name>_test.go` no
   mesmo pacote.
4. Rode `make opencli` e revise o diff de `docs/opencli.json`.
5. Rode `make validate`, também ao concluir o escopo inteiro.

## Contrato de um comando

Um comando é um `*cli.Command` (ver `internal/cli/registry.go`). O campo
`Run` tem a assinatura `func(ctx *cli.Context) (cli.Result, error)`.

`ctx.Args` traz os posicionais validados; `ctx.Options` traz as opções pelo
nome longo sem o prefixo `--` (`ctx.Options.Bool("force")`,
`ctx.Options.String("limit")`, `ctx.Options.Has("limit")`); `ctx.JSON`
indica o formato; `ctx.Stderr` recebe progresso; `ctx.Interactive` diz se
stdin e stdout são TTY. `OptionDefinition.Default` é metadado; o parser não
o aplica em `ctx.Options`. Resolva o padrão em `Run`.

Exemplo de resultado para um arquivo em `internal/cli/commands/`:

```go
package commands

import (
    "github.com/promovaweb/termfy-starter-kit-go/internal/app"
    "github.com/promovaweb/termfy-starter-kit-go/internal/cli"
)

func keyValueResult(key, value string) cli.Result {
    return cli.Result{
        Data: map[string]any{"key": key, "value": value},
        TextFunc: func() string {
            return cli.Table([][2]string{{key, value}})
        },
        Code: app.ExitSuccess,
    }
}
```

| Atalho de erro | Função em `internal/app/errors.go` |
| --- | --- |
| usage | `app.ErrUsage` |
| config | `app.ErrConfig` |
| credentials | `app.ErrCredentials` |
| network | `app.ErrNetwork` |
| notFound | `app.ErrNotFound` |
| permission | `app.ErrPermission` |
| noTty | `app.ErrNoTTY` |
| mcp | `app.ErrMCP` |
| interrupted | `app.ErrInterrupted` |

Para erros de sistema de arquivos, `app.ClassifyFSError(err, fallback, context)`
converte `os.ErrPermission` e `os.ErrNotExist` na família correta.

## Formatação de texto

Use `internal/cli/format.go`:

- `cli.Table([][2]string{{key, value}})` para pares alinhados;
- `cli.Section("Title")` para cabeçalhos;
- `cli.Blocks(a, b, c)` para juntar com linha em branco, ignorando vazios;
- `cli.Color.OK`, `cli.Color.Warn`, `cli.Color.Error`, `cli.Color.Dim`,
  `cli.Color.Strong`, `cli.Color.Code`.

A máscara de segredos é `config.Mask(value)`.

## OpenCLI

O documento é gerado por `internal/cli/opencli.go`. `make opencli` grava
`docs/opencli.json`; `make opencli-check` (`go run ./tools/checkopencli`)
falha quando o arquivo divergir do registro.

## Compatibilidade

Starter kit Go a partir da v0.1.0 (specs em Markdown puro e sem command
`spec`). Caminhos citados: `internal/cli/registry.go`,
`internal/cli/commands/root.go`, `internal/cli/commands/<name>.go`,
`template/command/example.go`, `internal/cli/commands/cli_test.go`,
`docs/cli.md` e `docs/opencli.json`.
