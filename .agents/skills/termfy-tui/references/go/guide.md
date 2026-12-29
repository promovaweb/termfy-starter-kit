# termfy-tui no kit Go

Complementa o `SKILL.md` e as referências da skill com os caminhos, as APIs
e os comandos do `termfy-starter-kit-go`, que usa Bubble Tea v2
(`charm.land/bubbletea/v2`) sobre o canvas próprio em `internal/tui/`. As
seções seguem a ordem da skill.

O helper de atalho citado na introdução é `tui.ShortcutBadge(ctx.Theme(), key)`.

## Leia antes

1. Confira as versões de `charm.land/bubbletea/v2`, `charm.land/bubbles/v2`,
   `charm.land/lipgloss/v2` e `charm.land/glamour/v2` em `go.mod`.
2. Abra `internal/tui/screen.go`, `internal/tui/context.go`,
   `internal/tui/components.go`, `internal/tui/canvas.go`,
   `internal/tui/theme.go`, `internal/tui/icons.go`, `internal/tui/shell.go`
   e `internal/tui/screens/registry.go`.

## Contratos de implementação

1. Toda tela implementa a interface `tui.Screen` (embutindo `tui.BaseScreen`
   para os métodos opcionais) e desenha no `*tui.Canvas` dentro de `Render`.
2. As telas ficam em `internal/tui/screens/`, uma por arquivo.
3. Os componentes ficam em `internal/tui/components.go`; os tokens de
   espaçamento de `ctx.Space()` ficam em `internal/tui/spacing.go`.
4. Cada comando da tela é um `tui.Action` retornado por `Actions()`.
5. Botões usam `tui.Button` e `tui.Buttons`, que registram zona de clique e
   parada de `Tab` (`c.Zone` e `c.Focusable`) no mesmo retângulo desenhado.
6. Trabalho bloqueante (leitura de disco, cofre, banco, rede, Markdown)
   nunca roda em `Render` nem diretamente em `Update`: dispare em
   `ctx.Async(func() any { ... })` e trate o payload em `Update(ctx, msg)`.
   Respostas atrasadas de telas já deixadas são descartadas pelo shell.
7. Pare timers e libere estado transitório em `OnLeave` e `OnPause`.
8. Uma tela nunca chama `os.Exit()`. Para encerrar a TUI, chame `ctx.Quit()`.

## Procedimento

1. Copie `template/screen/example.go` para `internal/tui/screens/<id>.go`,
   remova `//go:build termfytemplate` e ajuste o pacote para `screens`.
2. Registre a tela em `All()` e `IDs` de `internal/tui/screens/registry.go`.
   Para permitir abertura inicial por configuração, adicione o id em
   `tui.initialTab` (`internal/config/settings.go`); `--tab` em
   `internal/cli/commands/tui.go` já usa `screens.IDs`.
3. Teste a tela com o harness de `internal/tui/harness_test.go` em 60×16,
   80×24 e 120×32, cobrindo teclas (`key`), cliques (`click` / `clickText`),
   roda (`wheel`), `Tab`/`Shift+Tab` e diálogos. O código está em
   [screen-tests.md](screen-tests.md).

## Itens da spec

Execute `make validate`.

## Componentes em `internal/tui/components.go`

| Conteúdo | Ponto de partida | Conferência |
| --- | --- | --- |
| Card com borda | `tui.Panel` | Título, ícone, borda ativa e recorte interno |
| Texto com rolagem | `tui.ScrollPanel` | `ScrollBy`, `ScrollTo`, scrollbar e roda do mouse |
| Pares chave/valor | `tui.KeyValueTable` e `tui.KV` | Alinhamento de rótulos e contraste |
| Lista selecionável | `tui.List` e `ListPanel` | Seleção, clique, ativação, foco `Tab` e rolagem |
| Tabela ordenável | `tui.Table` | Colunas, ordenação no cabeçalho, 1º clique seleciona, 2º ativa |
| Ação de uma linha | `tui.Button` e `tui.Buttons` | `ShortcutBadge`, tecla, clique, hover e foco `Tab` |
| Estados vazios e erro | `tui.StateView` | `StateLoading`, `StateEmpty`, `StateError` e botão de ação |
| Progresso e espera | `tui.Spinner` e `tui.ProgressBar` | Animação em `ctx.Animate()`, fallback ASCII |
| Hiperlink clicável | `tui.Link` e `tui.LinkZone` | OSC 8 e cópia para clipboard no clique |
| Divisão vertical | `tui.Split` | Respeita `gap`, `minH` e altura disponível |

## Teclado, diálogos e formulários

- O shell (`internal/tui/shell.go`) trata atalhos globais (`1`-`9`, `Tab`,
  `Shift+Tab`, `Ctrl+K`, `?`, `q`, `Ctrl+C`) e mantém o percurso de `Tab`
  preso dentro de um diálogo aberto, devolvendo o foco ao fechar.
- Diálogos respondem por callback, sem bloquear `Update`:
  - `ctx.Confirm(tui.ConfirmOptions{...}, func(ok bool) { ... })`
  - `ctx.Prompt(tui.PromptOptions{..., Validate: fn}, func(val string, ok bool) { ... })`
  - `ctx.Choose(tui.ChooseOptions{...}, func(idx int, ok bool) { ... })`
  - `ctx.Secret(tui.SecretOptions{...}, func() { ... })` (oculta até `v` e
    limpa ao fechar)
- Avisos e linha de status: `ctx.Notify(msg, tui.ToneOK)` e `ctx.Status(text)`.
- Recarga ao mudar arquivo em disco: retorne os caminhos em `Watch() []string`.

## Design modern unix

- Os tokens de espaçamento vivem em `internal/tui/spacing.go` (`ctx.Space()`).
- A tabela de slots padrão é `DefaultTerminalSlots` em
  `internal/tui/theme.go`. Toda cor vem dos 16 slots ANSI (`ANSIBlue`,
  `ANSICyan`, etc.) ou de `DefaultColor`. Não há cores RGB fixas na TUI.
- Glifos vivem em `tui.Glyphs` (`internal/tui/theme.go`); ícones por papel
  em `tui.IconSets` (`internal/tui/icons.go`) com `tui.WithIcon`.
- `tui.TextWidth` e `tui.FitText` (`internal/tui/text.go`) medem largura
  em células de terminal, evitando desalinhamento com acentos e CJK.

## Diagnóstico

- Texto cortado ou vazando da borda: confira se o trecho respeita `c.Clip(inner)`
  e usa `tui.FitText` ou `tui.Wrap`.
- Ação que funciona por tecla mas não por clique (ou sem foco `Tab`):
  confira se `Render` registrou `c.Zone` e `c.Focusable` chamando a mesma
  função do `Action.Run`.
- Resultado assíncrono sobrescrevendo tela nova: sempre use `ctx.Async`;
  o shell descarta automaticamente resultados de gerações antigas.

## Compatibilidade

Starter kit Go a partir da v0.1.0 (Bubble Tea v2, canvas próprio, tokens em
`internal/tui/spacing.go`, paleta de comandos em `Ctrl+K`, diálogos
`Confirm`, `Prompt`, `Choose` e `Secret`, `ctx.Layout()` com `LayoutWide`,
`LayoutMedium` e `LayoutCompact`, `Watch()`, `OnPause`/`OnResume`, tema
`terminal` com slots ANSI e `tui.motion`). Caminhos citados:
`internal/tui/screen.go`, `internal/tui/context.go`,
`internal/tui/components.go`, `internal/tui/canvas.go`,
`internal/tui/theme.go`, `internal/tui/icons.go`, `internal/tui/spacing.go`,
`internal/tui/shell.go`, `internal/tui/screens/registry.go`,
`template/screen/example.go`, `internal/tui/harness_test.go` e
`internal/tui/shell_test.go`.
