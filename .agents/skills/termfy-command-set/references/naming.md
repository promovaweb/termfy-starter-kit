# Nomes e contratos de uma família

## Recurso e verbo

Use o recurso no plural e o verbo em inglês, como `orders list`,
`orders show`, `orders create`, `orders update` e `orders delete`.
Conserve o vocabulário já publicado pelo projeto. Não adicione aliases
sem previsão na spec. Para MCP, use `orders_list`, `orders_show`,
`orders_create`, `orders_update` e `orders_delete`.

Exporte o agrupador como `ordersCommand` e a função de registro de tools
como `registerOrdersTools`. A screen pode ser `ordersScreen` com id
`orders`. Esses nomes são exemplos de novos identificadores do projeto.
A forma dos objetos vem da definição de command, da função de registro de
tools e do contrato de tela do kit; onde cada um é declarado está no guide
da linguagem.

## Options e arguments

| Entrada | Regra |
| --- | --- |
| `--limit <n>` | inteiro positivo com teto e padrão definidos na spec; converta e valide em `run` |
| `--status <status>` | valores de enum da spec em `argument.values`; ausência não cria filtro |
| `--json` | global; não declare novamente nas folhas |
| `<id>` | argument obrigatório para show, update e delete, se esse for o contrato do recurso |
| cursor | acrescente `--cursor` somente se a paginação pública estiver na spec |
| payload | use campos tipados ou arquivo/stdin conforme a spec; nunca use arguments para tokens |
| confirmação | implemente `--yes` somente quando previsto; a tool precisa de contrato próprio sem prompt |

Use as options `limit` e `status` e os arguments recebidos no contexto. O
parser entrega strings para options com valor. Em MCP, o schema de entrada
pode converter o contrato em números e enums validados; ambos os adaptadores devem chegar à mesma função
com a mesma forma normalizada. `interactive: true` não verifica TTY sozinho.

## Dados por verbo

Use a spec como fonte. Na ausência de um contrato publicado, proponha estas
formas antes de implementar. Os nomes do exemplo são do domínio de pedidos:

| Verbo | Função compartilhada sugerida | `data` da CLI e objeto da tool |
| --- | --- | --- |
| list | `listOrders(input)` | `{ count, orders, nextCursor }` |
| show | `getOrder(id)` | `{ order }` |
| create | `createOrder(input)` | `{ order, created }` |
| update | `updateOrder(id, input)` | `{ order, updated }` |
| delete | `deleteOrder(id)` | `{ id, deleted }` |

`count` conta os itens retornados, não o total remoto, salvo definição
explícita. Use `nextCursor: null` no fim da lista. `created`, `updated` e
`deleted` descrevem o efeito confirmado, não apenas a tentativa. Para uma
API que aceite trabalho assíncrono com 202, modele o estado pendente na
spec em vez de afirmar que a operação terminou.

Não devolva resposta HTTP, objeto de erro ou elemento de tela como `data`.
A CLI monta `text` com os helpers de tabela, seção e blocos do kit; a tool
serializa o resultado e a screen usa os mesmos dados. Falha não vira lista
vazia nem sucesso com campos obrigatórios ausentes.

## Exit codes e falhas

Declare códigos por folha, sem presumir herança do agrupador. Use o exit
code de credenciais (4) para token ausente, o de configuração (3) para
configuração inválida e o de rede ou API (5) para falha HTTP ou de
transporte do client. O erro de rede conserva o status remoto nos
`details`. Não remapeie silenciosamente um 404 remoto para código 6 se o
client e a spec definem código 5. Use o exit code de ausência (6) para uma ausência
de domínio apenas quando esse contrato estiver definido e testado.

A camada MCP não usa exit code de processo para uma falha de operação.
Converta o erro de aplicação em resposta com `isError: true`, texto útil e, quando
houver dados estruturados de erro, o mesmo objeto em `structuredContent`.
Não exponha campos sensíveis dos `details`. Na screen, apresente o erro e
uma ação de tentar novamente, sem deixar operação assíncrona rejeitada sem
tratamento.

## Lista e detalhe na TUI

A screen da família segue o padrão lista e detalhe: `table` para a coleção e
`keyValueTable` no painel de detalhe. Em `wide`, tabela à esquerda e detalhe
à direita. Em `medium`, tabela em cima e detalhe embaixo. Em `compact`, uma
visão por vez, com ação de voltar.

Separe labels de ids. O índice selecionado aponta para a coleção que gerou
os labels; não extraia ids a partir do texto renderizado. `table` retorna
`box`, `move`, `select`, `selected`, `setRows` e `sortBy`. Use índices
válidos. Para coleção vazia, `selected()` é -1.

Declare as ações em `actions`, com `keys`, `description`, `icon` e `run`:
`n` cria pelo `ctx.prompt`, `return` abre o detalhe, `d` apaga com
`ctx.confirm` e `danger: true`, `r` recarrega. O clique na linha chama a
mesma função da ação. Use `stateView` para os estados vazio, carregando e
erro, com botão de tentar de novo.

`mount(ctx)` retorna o elemento raiz da tela de forma síncrona. Carregue a coleção em
`onEnter(ctx)` e guarde uma geração de request ou mecanismo de cancelamento.
Invalide a geração em `onLeave(ctx)` para impedir que uma resposta antiga
altere uma screen que já saiu. Ao recarregar, atualize a `table` com
`setRows`; não acumule componentes a cada refresh.
