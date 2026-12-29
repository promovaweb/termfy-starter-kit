# termfy-api no kit Go

Complementa o `SKILL.md`, o `client-contract.md` e o `client-tests.md` com
os caminhos, as APIs e os comandos do `termfy-starter-kit-go`. As seções
seguem a ordem da skill.

## Destinos

Crie sob `internal/` a pasta nova `api` e o arquivo `<service>.go` dentro
dela. Crie o arquivo de teste `<service>_test.go` na mesma pasta `api`.

## Leia antes

- `internal/config/credentials.go`, `internal/config/settings.go`,
  `internal/config/paths.go`, `internal/app/errors.go` e
  `internal/app/exitcodes.go`.
- `internal/config/config_test.go` para isolar configuração e cofre.
- [Testes com httptest](testing-with-httptest.md).

## Regras

1. Centralize o `*http.Client` e todas as chamadas HTTP no client do serviço.
2. Leia o token com `config.GetCredential("<service>.token")`, substituindo
   o marcador por uma string literal, como `config.GetCredential("shop.token")`.
   Preserve `*app.Error` de configuração e credenciais sem cair no retry de
   rede.
3. Declare `<service>.baseUrl` em `settingsSchema`
   (`internal/config/settings.go`). Use `config.ReadSettings()` e
   `config.GetPath(settings, "<service>.baseUrl")` para ler a URL.
4. Use `context.WithTimeout` novo em cada tentativa, respeitando o menor
   valor entre o limite por tentativa e o prazo restante do `ctx` recebido.
5. Converta falhas de transporte e status inesperados em
   `app.ErrNetwork(message, details)`, com `app.ExitNetworkOrAPI`.
6. Use `net/http/httptest` (`httptest.NewServer`) em loopback nos testes.

## Contrato do client

Entrada do schema em `internal/config/settings.go`:

```go
package config

var shopSetting = SettingDefinition{
    Key:         "shop.baseUrl",
    Type:        SettingString,
    Default:     "https://api.example.com",
    Description: "Base URL for the shop API.",
}
```

Acrescente a entrada ao slice `settingsSchema`. Leia-a com
`config.GetPath(settings, "shop.baseUrl")` e o token com
`config.GetCredential("shop.token")`. Na conferência manual, cada
`config.GetCredential("<nome>")` em `internal/` precisa aparecer em
Credentials do `CLISPEC.md` quando a spec fecha.

Tipos locais a criar no pacote `api`:

```go
package api

// Order represents one order returned by the shop API.
type Order struct {
    ID     string `json:"id"`
    Status string `json:"status"`
}

// ListOrdersInput holds pagination and filter options for listing orders.
type ListOrdersInput struct {
    Limit  int
    Status string
    Cursor string
}

// OrdersPage is a single page of orders.
type OrdersPage struct {
    Items      []Order `json:"items"`
    NextCursor *string `json:"nextCursor"`
}
```

Valide os campos obrigatórios após `json.Unmarshal` e trate respostas 204
sem decodificar JSON. Limite a leitura do corpo de erro com `io.LimitReader`
para evitar alocação excessiva e nunca inclua headers de autorização ou
segredos na mensagem ou em `Details`.

Monte query com `net/url` (`url.Parse` e `url.Values`) e codifique
identificadores no path com `url.PathEscape`.

Na tabela de erros (`internal/app/errors.go`), o erro de credenciais é
`app.ErrCredentials`, o de configuração é `app.ErrConfig` e o de rede é
`app.ErrNetwork`. Não capture `*app.Error` de configuração, cofre ou
validação de entrada no mesmo ramo de retry de rede.

O contrato do starter kit aceita dados adicionais no segundo argumento:

```go
package api

import "github.com/promovaweb/termfy-starter-kit-go/internal/app"

func unavailableError(attempts int) error {
    return app.ErrNetwork("Shop API request failed.", map[string]any{
        "service":  "shop",
        "method":   "GET",
        "status":   503,
        "body":     "Service temporarily unavailable",
        "attempts": attempts,
    })
}
```

`app.ErrNetwork` cria `*app.Error` com `app.ExitNetworkOrAPI`. Use
`"status": nil` e `"body": nil` se nenhuma resposta chegou. Com 429 acima do
orçamento de tentativas, devolva `app.ErrNetwork` com `"status": 429`.

## Passos

1. Crie a pasta `api` sob `internal/` e o arquivo `<service>.go`.
2. Acrescente a key de URL em `internal/config/settings.go`.
3. Crie erros de transporte usando `internal/app/errors.go`.
4. Crie `<service>_test.go` na pasta `api` sob `internal/`, seguindo
   [testing-with-httptest.md](testing-with-httptest.md).
5. Nos commands, declare `app.ExitCredentials`, `app.ExitConfig` e
   `app.ExitNetworkOrAPI` em `ExitCodes` quando aplicáveis.
6. Rode `make test` e `make vet`. Se a CLI mudar, rode `make opencli` antes
   de `make validate`.

## Compatibilidade

Starter kit Go a partir da v0.1.0 (specs em Markdown puro e sem command
`spec`). Referências existentes em `internal/config/settings.go`,
`internal/config/credentials.go`, `internal/config/paths.go`,
`internal/app/errors.go`, `internal/app/exitcodes.go`,
`internal/config/config_test.go`, `docs/configuration.md` e `docs/cli.md`. A
pasta `api` sob `internal/` e o teste por serviço são criados pela aplicação
desta skill.
