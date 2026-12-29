# Testar o client com httptest

Implementa no kit Go o que [client-tests.md](../client-tests.md) pede.

Crie o arquivo `<service>_test.go` dentro da pasta `api` sob `internal/`.
Execute com `go test ./...` ou `make test`. O client deve falar com um
servidor HTTP local real; não substitua `http.RoundTripper` por um dublê que
esconda headers, serialização, timeout ou leitura do corpo.

## Servidor controlado

Use `httptest.NewServer` (loopback e porta aleatória) para evitar conflito
entre testes. Este helper pode ficar no próprio arquivo de teste e não
depende de serviço externo:

```go
package api_test

import (
    "encoding/json"
    "io"
    "net/http"
    "net/http/httptest"
    "sync"
    "testing"
    "time"
)

type recordedCall struct {
    Method string
    Path   string
    Body   string
}

type fakeAPI struct {
    server            *httptest.Server
    mu                sync.Mutex
    calls             []recordedCall
    remainingFailures int
    responseDelay     time.Duration
}

func startFakeAPI(t *testing.T) *fakeAPI {
    t.Helper()
    f := &fakeAPI{}
    f.server = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        raw, _ := io.ReadAll(r.Body)
        f.mu.Lock()
        f.calls = append(f.calls, recordedCall{
            Method: r.Method,
            Path:   r.URL.RequestURI(),
            Body:   string(raw),
        })
        delay := f.responseDelay
        fail := f.remainingFailures > 0
        if fail {
            f.remainingFailures--
        }
        f.mu.Unlock()

        if r.Header.Get("Authorization") != "Bearer test-token" {
            w.Header().Set("Content-Type", "application/json")
            w.WriteHeader(http.StatusUnauthorized)
            _ = json.NewEncoder(w).Encode(map[string]string{"message": "Unauthorized"})
            return
        }
        if delay > 0 {
            time.Sleep(delay)
        }
        if fail {
            w.Header().Set("Content-Type", "application/json")
            w.WriteHeader(http.StatusServiceUnavailable)
            _ = json.NewEncoder(w).Encode(map[string]string{"message": "Unavailable"})
            return
        }
        w.Header().Set("Content-Type", "application/json")
        _ = json.NewEncoder(w).Encode(map[string]any{
            "items":      []map[string]string{{"id": "o1", "status": "open"}},
            "nextCursor": nil,
        })
    }))
    t.Cleanup(f.server.Close)
    return f
}

func (f *fakeAPI) URL() string { return f.server.URL }

func (f *fakeAPI) FailNext(count int) {
    f.mu.Lock()
    f.remainingFailures = count
    f.mu.Unlock()
}

func (f *fakeAPI) Delay(d time.Duration) {
    f.mu.Lock()
    f.responseDelay = d
    f.mu.Unlock()
}
```

O helper retorna a forma JSON do exemplo de client. Adapte-a ao contrato
real. Adicione respostas controladas para 429, paginação, 204, JSON
inválido, corpos longos e conteúdo sensível fictício. Para falha de conexão,
feche `f.server.Close()` antes de chamar o client e confira o limite de
tentativas.

## Isolar configuração e credenciais

Use os helpers de `internal/config/paths.go`, `internal/config/settings.go`
e `internal/config/credentials.go`:

1. Chame `t.TempDir()` e aponte `t.Setenv(config.HomeVariable(), dir)`.
2. Limpe a variável herdada com `t.Setenv(config.MasterKeyVariable(), "")`.
3. Grave `shop.token` com `config.SetCredential("shop.token", "test-token")`.
4. Use `config.ReadSettings`, `config.SetPath` e `config.WriteSettings` para
   apontar `shop.baseUrl` para `fake.URL()`. Autorize HTTP apenas para
   loopback no contexto de teste do client.
5. `t.Setenv` e `t.TempDir` restauram o ambiente e removem a pasta ao fim do
   teste; `t.Cleanup(f.server.Close)` encerra o servidor.

Não chame `t.Parallel()` em testes que usam `t.Setenv`. Passe o ambiente
isolado a subprocessos; não deixe a CLI herdar a pasta pessoal. Confira
`internal/config/config_test.go` para o padrão de isolamento já usado no
starter kit.

## Casos que precisam passar

A lista de casos é comum a todas as linguagens e está em
[client-tests.md](../client-tests.md). Cada caso vira um teste neste
arquivo.

Nas asserções, use `app.AsError(err)` e `app.ExitNetworkOrAPI` de
`internal/app/errors.go` e `internal/app/exitcodes.go`. Confira `appErr.Code`
e `appErr.Details`, não apenas o texto. Capture o erro da chamada real ao
client; um teste que chama só o dublê não confere a integração.
