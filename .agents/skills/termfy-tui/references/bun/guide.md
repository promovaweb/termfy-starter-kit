# termfy-tui no kit Bun

Complementa o `SKILL.md` e as referências da skill com os caminhos, as APIs
e os comandos do `termfy-starter-kit-bun`, que usa o OpenTUI Core pela API
imperativa. As seções seguem a ordem da skill.

O helper de atalho citado na introdução é `shortcutBadge(tecla, ctx.theme)`.

## Leia antes

2. Confira a versão instalada de `@opentui/core`, o lock e o runtime.
   Leia [fontes e compatibilidade](opentui-sources.md).
3. Abra `src/tui/index.ts`, `src/tui/screen.ts`, `src/tui/components.ts`,
   `src/tui/theme.ts`, `src/tui/icons.ts`, `src/tui/pointer.ts` e
   `src/tui/screens/index.ts`. O código do projeto define quais recursos do
   OpenTUI já estão integrados.

## Documentação OpenTUI por tarefa

| Tarefa | Documentação OpenTUI copiada |
| --- | --- |
| Montar e registrar uma aba | [Renderables](opentui/core-concepts/renderables.mdx) |
| Escolher a composição da tela | [Layout](opentui/core-concepts/layout.mdx) |
| Redimensionar, alinhar e rolar | [Layout](opentui/core-concepts/layout.mdx), [ScrollBox](opentui/components/scrollbox.mdx), [texto e células](opentui/core-concepts/text-and-cells.mdx) |
| Selecionar, editar e mudar o foco | [Keyboard](opentui/core-concepts/keyboard.mdx), [Interaction](opentui/core-concepts/interaction.mdx), [Input](opentui/components/input.mdx) |
| Consultar API e atualizar a tela | [Lifecycle](opentui/core-concepts/lifecycle.mdx) |
| Criar gráficos de linhas e barras | [FrameBuffer](opentui/components/frame-buffer.mdx) e [charts.md](charts.md) |
| Diagnosticar comportamento | [Troubleshooting](opentui/test-and-debug/troubleshooting.mdx) |
| Adaptar um exemplo completo | [Exemplos](examples/README.md) e [Testing](opentui/core-concepts/testing.mdx) |
| Conferir antes de entregar | [Renderables](opentui/core-concepts/renderables.mdx) |

Os exemplos usados pelas referências comuns: `async-screen.ts` e
`latest-task.ts` (estado e cleanup) e `input-field.ts` (campo de texto),
todos em [examples/](examples/README.md).

## Contratos de implementação

1. Use a API imperativa de `@opentui/core`. Não adicione React, Solid ou
   outro gerenciador de estado para construir uma aba.
2. As telas ficam em `src/tui/screens/`, uma por arquivo.
3. Os componentes estão em `src/tui/components.ts`; os tokens de
   `ctx.space` em `src/tui/spacing.ts`. `spacer(renderer, height)` não
   recebe tema.
5. Cada comando da tela é uma `ScreenAction`.
6. `button({ key, label, icon, onPress })`. Para o ponteiro de mão e o
   retorno ao sair, use `clickable` de `src/tui/pointer.ts`.
12. Trate também `renderer` emitindo `destroy`.
14. Uma tela não chama `process.exit()`.

## Procedimento

2. Ajuste pelo exemplo de [examples/README.md](examples/README.md).
4. Registre a tela em `src/tui/screens/index.ts`. Para permitir abertura
   direta, atualize também `tui.initialTab` em `src/config/settings.ts` e
   `--tab` em `src/cli/commands/tui.ts`.
6. Teste a tela com `createTestRenderer` e a navegação pelo `mountTui`. Use
   `setup.mockMouse` para o clique, o hover e a roda, além de
   `mockInput.pressKey` para a tecla da mesma ação e
   `mockInput.pressArrow("down")` para as setas. O código está em
   [screen-tests.md](screen-tests.md).

## Itens da spec

Execute `bun run validate`.

## Componentes do OpenTUI

| Conteúdo | Ponto de partida | Conferência |
| --- | --- | --- |
| Texto e status | `TextRenderable` | Quebra, contraste, texto vazio e atualização de `content` |
| Agrupamento | `BoxRenderable` ou `panel` | Bordas, tamanho mínimo e filhos que podem encolher |
| Lista com ação | `listPanel` ou `SelectRenderable` | Seleção, clique, ativação, vazio e último item |
| Ação de uma linha | `button` | Tecla, clique, hover e ícone do papel |
| Conteúdo longo | `ScrollBoxRenderable` | Altura delimitada e item selecionado visível |
| Edição de linha | `InputRenderable` | Foco, mudança, submissão e cancelamento |
| Edição multilinha | `TextareaRenderable` | Movimento do cursor e separação entre Enter e salvar |
| Markdown ou código | `MarkdownRenderable`, `CodeRenderable` | Disponibilidade na versão, custo de parsing e tamanho |
| Comparação textual | `DiffRenderable` | Linhas longas, modo escolhido e rolagem |
| Tabela | `TextTableRenderable` | Colunas, cabeçalho e alternativa em terminal estreito |

Consulte o `.mdx` correspondente em [opentui/components/](opentui/README.md) e os tipos instalados
antes de usar propriedades. Esses componentes não têm a mesma API entre si.

## Teclado e formulários

- `mountTui` trata as teclas globais. O retorno `true` de `onKey` não
  cancela por si só todos os listeners do OpenTUI.
- Um formulário não fica pronto apenas ao montar `InputRenderable`. Não
  espere o nome `ctrl+s`: confira o `KeyEvent` da versão instalada.
- Use `InputRenderableEvents.INPUT` para acompanhar alterações quando a API
  instalada oferecer esse evento. Confira `CHANGE` e `ENTER` separadamente.
- O exemplo `input-field.ts` monta apenas o componente e seus eventos.

## Design modern unix

- O cabeçalho mostra o runtime, por exemplo `linux-x64 · Bun 1.4.4`.
- Os tokens de espaçamento vivem em `src/tui/spacing.ts`.
- A tabela de slots padrão é `DEFAULT_TERMINAL_SLOTS`. No tema `terminal`,
  um token aponta para `RGBA.fromIndex(slot)`, `RGBA.defaultForeground()` ou
  `RGBA.defaultBackground()`. A escolha de slot fica em
  `chooseTerminalSlots`.
- Cores literais só em `src/tui/theme.ts`; glifos só em `src/tui/icons.ts`;
  nenhum `console.log`. O helper que junta ícone e rótulo é `withIcon`.

## Diagnóstico

- Caixa com rolagem é `ScrollBox`; a rolagem até o filho é
  `scrollChildIntoView`. O evento de tecla é `KeyEvent`.
- Acentos e CJK desalinham quando o comprimento JS é tratado como células.

### FFI e execução local

Na verificação deste material em Node.js 26.8.1 com OpenTUI 0.8.3, a criação
do renderer encontrou `OpenTUI native FFI is not available for this runtime
yet`. A importação e os tipos não demonstram que a biblioteca nativa foi
inicializada. Relate essa falha como limitação de execução; não substitua o
renderer por um mock e apresente o resultado como captura real.

O produto Termfy usa Bun. Execute os testes de frame num ambiente compatível
com as instruções do projeto. No Hub, os validadores desta biblioteca usam
Node.js e distinguem verificação de tipos de execução nativa.

## Compatibilidade

Starter kit a partir da v0.13.0 (tokens de espaçamento em `ctx.space`,
paleta de comandos em `Ctrl+K` e `:`,
`ctx.layout()` com as faixas `wide`, `medium` e `compact`, diálogos
`confirm`, `prompt` e `choose`, toasts, `Screen.watch()`,
`onPause`/`onResume`, setting `tui.motion`, componentes `table`,
`stateView`, `spinner`, `progressBar`, `link` e `src/tui/pointer.ts`) e
OpenTUI Core 0.8.4, conferidos no checkout. A faixa `^0.8.4` não prova qual
versão está instalada. As referências originais em `opentui/` permanecem
com licença e marcador `.terceiros`; os guias e exemplos Termfy ficam fora
dessa pasta.
