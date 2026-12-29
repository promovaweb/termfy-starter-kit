# Testes de tela no kit Go

Implementa no kit Go as regras de [screen-tests.md](../screen-tests.md).

Separe testes de estado puro da tela e testes integrados no shell
(`tui.NewModel` em modo `Manual: true`). O harness de
`internal/tui/harness_test.go` dirige o modelo Bubble Tea por mensagens,
sem terminal físico, executando `tea.Cmd` de forma síncrona e disparando
timers manualmente via `fire()`.

## Harness de teste

No pacote `tui_test` (`internal/tui/`), `newHarness` monta o shell completo
com `Manual: true`, `Width`, `Height` e `InitialTab`:

```go
package tui_test

import "testing"

func TestAboutTabAndQuit(t *testing.T) {
    setupHome(t)
    h := newHarness(t, 120, 32, harnessOptions{tab: "about"})
    h.checkGeometry(120, 32)
    h.mustContain("Credits")
    h.key("q")
    if !h.quit {
        t.Fatal("expected q to quit the TUI")
    }
}
```

Isole a pasta de dados com `setupHome(t)` (que usa `t.TempDir()`,
`t.Setenv(config.HomeVariable(), dir)` e limpa `config.MasterKeyVariable()`).
Nunca altere `HOME`. `t.Setenv` restaura o ambiente ao fim do teste.

Para testar uma tela isolada fora da lista padrão, passe `screens: []tui.Screen{...}`
em `harnessOptions`.

## Matriz de comportamento

| Cenário | O que conferir |
| --- | --- |
| Montagem | Títulos, conteúdo inicial, `checkGeometry(w, h)` e atalhos visíveis |
| Navegação | Dígitos, `Tab` e `Shift+Tab` nos dois sentidos, ajuda (`?`), paleta (`ctrl+k`) e saída (`q`) |
| Lista ou tabela | Primeiro e último item, setas (`up`/`down`), rolagem (`wheel`), clique e estado vazio |
| Diálogo | Foco preso no diálogo, validação de `Prompt`, `Esc` cancela e `Enter` confirma |
| Consulta assíncrona | `h.hold = true` para conferir `StateLoading`, depois `h.release()` para erro, vazio e sucesso |
| Ciclo de vida | Trocar de aba durante `ctx.Async` e conferir que resultado antigo é descartado |
| Dimensões | `60×16` (compact), `80×24` (medium), `120×32` (wide) e abaixo do mínimo (`50×14`) |
| Tema | Paletas claras e escuras via `tui.TerminalTheme(colors)` com `ChooseTerminalSlots` |

Para testar carregamento assíncrono em etapas, ative `h.hold = true` antes
da ação, confira o estado de carregamento no frame, chame `h.release()` e
confira o estado final.

Para redimensionamento em execução, envie `tea.WindowSizeMsg{Width: w, Height: ht}`
com `h.send(...)` e verifique `h.checkGeometry(w, ht)`.

## Execução

```bash
go test ./internal/tui/...
make test
```
