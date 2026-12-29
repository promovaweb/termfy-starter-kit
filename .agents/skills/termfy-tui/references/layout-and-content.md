# Layout em células e conteúdo

Use esta referência com `termfy-tui`, [design modern unix](modern-unix-design.md)
e os capítulos de layout e de texto e células da biblioteca de TUI,
indicados no guide da linguagem. Confira os frames
nas dimensões documentadas em [testes](screen-tests.md).

## Medidas e composição

Largura é medida em colunas; altura, em linhas. O comprimento de uma string
JavaScript não mede sua largura no terminal. Acentos combinados, caracteres
CJK e símbolos podem ocupar quantidades diferentes de células. Não use
`slice()` para alinhar texto visível sem considerar largura e estilos.

Use `flexGrow: 1` no conteúdo que pode crescer e `minHeight: 0` no viewport
que precisa encolher. Cabeçalhos e linhas de status recebem `flexShrink: 0`
para não sumirem quando a lista cresce. Preserve as bordas, o padding e as
cores definidos pelo tema do projeto.

Uma largura lateral fixa de 50 colunas não cabe em todo terminal. Em telas
estreitas, empilhe os painéis ou apresente lista e detalhe em etapas. Recalcule
a composição quando as dimensões mudarem; não capture o tamanho só na entrada.

## Escolha do componente

| Conteúdo | Ponto de partida | Conferência |
| --- | --- | --- |
| Texto e status | nó de texto | Quebra, contraste, texto vazio e atualização do conteúdo |
| Agrupamento | caixa ou `panel` | Bordas, tamanho mínimo e filhos que podem encolher |
| Lista com ação | `listPanel` ou seletor da biblioteca | Seleção, clique, ativação, vazio e último item |
| Ação de uma linha | `button` | Tecla, clique, hover e ícone do papel |
| Conteúdo longo | caixa com rolagem | Altura delimitada e item selecionado visível |
| Edição de linha | campo de texto | Foco, mudança, submissão e cancelamento |
| Edição multilinha | área de texto | Movimento do cursor e separação entre Enter e salvar |
| Markdown ou código | visualizador de Markdown ou de código | Disponibilidade na versão, custo de parsing e tamanho |
| Comparação textual | visualizador de diff | Linhas longas, modo escolhido e rolagem |
| Tabela | tabela de texto | Colunas, cabeçalho e alternativa em terminal estreito |

O nome de cada componente na biblioteca de TUI da linguagem está no guide.
Consulte a documentação do componente e os tipos instalados antes de usar
propriedades. Esses componentes não têm a mesma API entre si.

## Lista e detalhe

O helper `listPanel` constrói linhas a partir de `items` na montagem. Ele não
expõe `setItems`. `move(delta)` muda o destaque; `select(index)` também chama
`onSelect`. Um clique na linha seleciona e ativa o item, o hover destaca a
linha sob o ponteiro e a roda rola a lista. `button` monta uma linha
acionável com a tecla e o rótulo. O clique chama a mesma função da ação.
Não suponha que `box.handleKeyPress` será chamado automaticamente:
o exemplo Termfy encaminha as teclas pelo `Screen.onKey`.

Para resultados substituídos por um filtro, mantenha o item selecionado por
identificador estável. Reconstrua apenas o componente da lista ou acrescente
um método de atualização ao helper com testes. Reordenação não pode ativar
um objeto diferente só porque manteve o mesmo índice.

## Logs e conteúdo crescente

Defina um limite de registros em memória e uma política de descarte. Rolagem
não limita a quantidade de nós criados. Agrupe atualizações frequentes e
preserve a posição quando o usuário estiver lendo linhas anteriores.

Sticky scroll é apropriado ao acompanhamento do final de um log, mas precisa
ser configurado e testado. Não force a posição inferior a cada atualização
se o usuário rolou para ler o histórico.

## Estados de apresentação

Mostre texto além da cor: `Loading`, `No results`, `Unable to load` e
`Ready`. Explique a ação disponível, como recarregar ou mudar o filtro. Não
exponha tokens, headers de autenticação ou respostas brutas de erro na tela.
Teste também descrições longas, ausência de valores e seleção vazia.
