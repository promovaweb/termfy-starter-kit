# Padrões copiáveis no kit Go

Implementa no kit Go os padrões descritos em [patterns.md](../patterns.md),
com os mesmos títulos de seção.

Cada bloco Go é um exemplo independente para o arquivo `*_test.go` do
respectivo pacote sob `internal/`. Integre-o aos testes existentes sem
duplicar imports ou helpers. Execute a partir da raiz do starter kit com
`go test ./...`. Os exemplos usam dados locais e não acessam rede.

## CLI em subprocesso

Modelo de `internal/cli/commands/cli_test.go`. O ambiente é passado apenas
ao subprocesso; `config.HomeVariable()` representa `<BIN>_HOME`, sem fixar
o nome do produto.

```go
// Exercises CLI JSON output in an isolated subprocess.
package commands_test

import (
    "bytes"
    "encoding/json"
    "os"
    "os/exec"
    "path/filepath"
    "runtime"
    "strings"
    "testing"

    "github.com/promovaweb/termfy-starter-kit-go/internal/app"
    "github.com/promovaweb/termfy-starter-kit-go/internal/config"
)

func TestAboutJSONSubprocess(t *testing.T) {
    _, file, _, ok := runtime.Caller(0)
    if !ok {
        t.Fatal("unable to locate module root")
    }
    repoRoot := filepath.Clean(filepath.Join(filepath.Dir(file), "..", "..", ".."))
    binPath := filepath.Join(t.TempDir(), "termfy")
    build := exec.Command("go", "build", "-o", binPath, ".")
    build.Dir = repoRoot
    build.Env = append(os.Environ(), "CGO_ENABLED=0")
    if out, err := build.CombinedOutput(); err != nil {
        t.Fatalf("go build failed: %v\n%s", err, string(out))
    }

    homeDir := t.TempDir()
    env := make([]string, 0, len(os.Environ())+2)
    for _, kv := range os.Environ() {
        if strings.HasPrefix(kv, config.HomeVariable()+"=") || strings.HasPrefix(kv, config.MasterKeyVariable()+"=") {
            continue
        }
        env = append(env, kv)
    }
    env = append(env, config.HomeVariable()+"="+homeDir, "NO_COLOR=1")

    cmd := exec.Command(binPath, "about", "--json")
    cmd.Env = env
    var stdout, stderr bytes.Buffer
    cmd.Stdout = &stdout
    cmd.Stderr = &stderr
    if err := cmd.Run(); err != nil {
        t.Fatalf("expected exit 0, got %v (stderr: %s)", err, stderr.String())
    }
    if stderr.Len() != 0 {
        t.Fatalf("expected empty stderr, got %q", stderr.String())
    }

    var result struct {
        OK      bool   `json:"ok"`
        Command string `json:"command"`
        Data    struct {
            Bin string `json:"bin"`
        } `json:"data"`
    }
    if err := json.Unmarshal(stdout.Bytes(), &result); err != nil {
        t.Fatalf("invalid json: %v", err)
    }
    m := app.GetManifest()
    if !result.OK || result.Command != m.Bin+" about" || result.Data.Bin != m.Bin {
        t.Fatalf("unexpected envelope: %+v", result)
    }
}
```

Para testar `--stdin`, atribua `cmd.Stdin = strings.NewReader("test-only-value\n")`.
Em falha de domínio, capture `*exec.ExitError` e valide `exitErr.ExitCode()`
contra `int(app.ExitCode)` e o envelope JSON de erro, além da ausência de
valores sensíveis.

## MCP via stdio

Modelo de `internal/mcpserver/integration_test.go`. A conexão é local contra
o binário compilado e a tool `about` não faz requisições externas.

```go
// Calls a local MCP tool through the stdio transport.
package mcpserver_test

import (
    "context"
    "encoding/json"
    "os"
    "os/exec"
    "path/filepath"
    "runtime"
    "strings"
    "testing"

    "github.com/modelcontextprotocol/go-sdk/mcp"
    "github.com/promovaweb/termfy-starter-kit-go/internal/app"
    "github.com/promovaweb/termfy-starter-kit-go/internal/config"
)

func TestMCPAboutOverStdio(t *testing.T) {
    _, file, _, ok := runtime.Caller(0)
    if !ok {
        t.Fatal("unable to locate module root")
    }
    repoRoot := filepath.Clean(filepath.Join(filepath.Dir(file), "..", ".."))
    binPath := filepath.Join(t.TempDir(), "termfy")
    build := exec.Command("go", "build", "-o", binPath, ".")
    build.Dir = repoRoot
    build.Env = append(os.Environ(), "CGO_ENABLED=0")
    if out, err := build.CombinedOutput(); err != nil {
        t.Fatalf("go build failed: %v\n%s", err, string(out))
    }

    home := t.TempDir()
    env := make([]string, 0, len(os.Environ())+2)
    for _, kv := range os.Environ() {
        if strings.HasPrefix(kv, config.HomeVariable()+"=") || strings.HasPrefix(kv, config.MasterKeyVariable()+"=") {
            continue
        }
        env = append(env, kv)
    }
    env = append(env, config.HomeVariable()+"="+home, "NO_COLOR=1")

    cmd := exec.Command(binPath, "mcp")
    cmd.Env = env
    client := mcp.NewClient(&mcp.Implementation{Name: "local-test", Version: "1.0.0"}, nil)
    ctx := context.Background()
    session, err := client.Connect(ctx, &mcp.CommandTransport{Command: cmd}, nil)
    if err != nil {
        t.Fatalf("client connect: %v", err)
    }
    defer session.Close()

    tools, err := session.ListTools(ctx, &mcp.ListToolsParams{})
    if err != nil {
        t.Fatalf("ListTools: %v", err)
    }
    found := false
    for _, tool := range tools.Tools {
        if tool.Name == "about" {
            found = true
            break
        }
    }
    if !found {
        t.Fatal("about tool not listed")
    }

    res, err := session.CallTool(ctx, &mcp.CallToolParams{Name: "about"})
    if err != nil || res.IsError {
        t.Fatalf("CallTool about failed: err=%v res=%+v", err, res)
    }
    raw, _ := json.Marshal(res.StructuredContent)
    var data map[string]any
    if err := json.Unmarshal(raw, &data); err != nil {
        t.Fatalf("invalid structured content: %v", err)
    }
    if data["bin"] != app.GetManifest().Bin {
        t.Fatalf("bin=%v want %s", data["bin"], app.GetManifest().Bin)
    }
}
```

Para testes rápidos de catálogo e schemas sem compilar o binário, use
`mcp.NewInMemoryTransports()`, como em `internal/mcpserver/mcpserver_test.go`.

## TUI por frame

Modelo de `internal/tui/shell_test.go`, usando o harness de
`internal/tui/harness_test.go`.

```go
// Checks tab navigation and quit without a physical terminal.
package tui_test

import "testing"

func TestNavigationAndQuit(t *testing.T) {
    setupHome(t)
    h := newHarness(t, 120, 32, harnessOptions{tab: "overview"})
    h.mustContain("Environment")
    h.key("5")
    h.mustContain("Credits")
    h.key("q")
    if !h.quit {
        t.Fatal("expected q to quit the TUI")
    }
}
```

Adapte o dígito da aba à ordem declarada em `internal/tui/screens/registry.go`.

## TUI nas três faixas de largura

Capture um frame por faixa. O shell remonta a screen ao mudar de faixa,
então cada tamanho recebe sua verificação de geometria e conteúdo.

```go
// Renders a screen at compact, medium and wide terminal sizes.
package tui_test

import "testing"

func TestScreenFitsThreeWidthClasses(t *testing.T) {
    setupHome(t)
    sizes := [][2]int{{60, 16}, {80, 24}, {120, 32}}
    for _, sz := range sizes {
        h := newHarness(t, sz[0], sz[1], harnessOptions{tab: "overview"})
        h.checkGeometry(sz[0], sz[1])
        h.mustNotContain("Terminal too small")
    }
}
```

Um tamanho abaixo de 60×16, como 50×14, exibe `"Terminal too small"` no
lugar da tela.

## Diálogo com confirmação e validação

No harness, abra o diálogo pela tecla ou clique da ação e responda com
`h.key("esc")` (cancelar) ou `h.key("enter")` (confirmar). Para `Prompt`,
digite com `h.typeText("...")`, confirme com `h.key("enter")` e verifique
que uma entrada inválida mantém o diálogo aberto com a mensagem de
validação. Para `Secret`, confira com `h.mustNotContain(secret)` antes de
pressionar `"v"`.

## Paleta de comandos e clique na tabela

Abra a paleta com `h.key("ctrl+k")`, filtre com `h.typeText("...")` e
confirme com `h.key("enter")`:

```go
h.key("ctrl+k")
h.typeText("about")
h.mustContain("About")
h.key("enter")
h.mustContain("Credits")
```

Para clique em linha de `tui.Table`, localize o texto com `h.find(text)` e
clique com `h.click(x, y)` (ou `h.clickText(text)`). Confira que o primeiro
clique seleciona, o segundo ativa e o clique no cabeçalho ordena.

## Configuração em pasta temporária

Modelo de `internal/config/config_test.go`. `t.Setenv` restaura o ambiente
anterior automaticamente, inclusive quando a máquina já tiver uma master
key configurada.

```go
// Verifies settings persistence without touching user configuration.
package config_test

import (
    "testing"

    "github.com/promovaweb/termfy-starter-kit-go/internal/config"
)

func TestSettingsPersistenceAndEnumValidation(t *testing.T) {
    t.Setenv(config.HomeVariable(), t.TempDir())
    t.Setenv(config.MasterKeyVariable(), "")

    settings, err := config.ReadSettings()
    if err != nil {
        t.Fatal(err)
    }
    if v, ok := config.GetPath(settings, "tui.theme"); !ok || v != "terminal" {
        t.Fatalf("tui.theme = %v (%v), want terminal", v, ok)
    }
    val, err := config.ConvertValue("tui.theme", "terminal")
    if err != nil {
        t.Fatal(err)
    }
    config.SetPath(settings, "tui.theme", val)
    if _, err := config.WriteSettings(settings); err != nil {
        t.Fatal(err)
    }
    reloaded, err := config.ReadSettings()
    if err != nil {
        t.Fatal(err)
    }
    if v, _ := config.GetPath(reloaded, "tui.theme"); v != "terminal" {
        t.Fatalf("reloaded tui.theme = %v, want terminal", v)
    }
    if _, err := config.ConvertValue("tui.theme", "unknown"); err == nil {
        t.Fatal("expected error for unknown enum value")
    }
}
```
