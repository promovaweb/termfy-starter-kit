# Gráficos de linha e barras

## Biblioteca

Use uma biblioteca que gere o gráfico como texto, para manter a API da
biblioteca de TUI que o kit já integra. Prefira licença permissiva, tipos
publicados e poucas dependências. Um componente de gráfico feito para outro
framework de interface serve só de referência externa; não o apresente como
compatível diretamente com `Screen.mount`. A biblioteca indicada para cada
linguagem, a versão pesquisada e a receita estão em
`references/<stack>/charts.md`.

## Receita para linhas e barras

A skill conduz a inclusão da dependência no projeto consumidor e atualiza o
lock. O usuário pede o gráfico; não precisa executar setup manual. Fixe a
versão ensaiada durante a integração. O framework não instala a biblioteca
de gráficos como dependência obrigatória de todos os produtos.

O adaptador recebe uma série, rejeita lista vazia e valores não finitos ou
negativos com uma mensagem, limpa os rótulos e devolve o texto do gráfico
para um nó de texto com a cor de `ctx.theme`. A lista de amostras deve
chegar ordenada pelo tempo para linhas. Rótulos limitados a ASCII bastam
para o primeiro ensaio; para nomes internacionais, implemente medição em
células sem cortar graphemes.

Não escreva em stdout nem use animações que escrevam no terminal enquanto a
TUI estiver aberta. Remova sequências ANSI do resultado e aplique
`ctx.theme` pela biblioteca de TUI. Isso produz um gráfico monocromático.
Múltiplas séries com cores distintas exigem um adaptador de spans, legenda e
testes adicionais.

## Dimensões e atualização

A largura pedida à biblioteca pode controlar só a área das barras: rótulos e
valores acrescentam colunas. Não assuma que essa opção limita a largura
total. A altura também pode incluir eixos, legendas e linhas vazias.

1. Meça o conteúdo disponível depois de bordas e padding.
2. Reserve colunas para rótulos, unidade e valores antes de definir a
   largura.
3. Reserve linhas para eixo, legenda e título antes de definir a altura.
4. Reduza a janela temporal ou agregue amostras quando não couberem.
   Informe o intervalo e o método usado; não descarte picos silenciosamente.
5. Recalcule o texto quando o tamanho ou as amostras mudarem. Atualize o
   conteúdo do nó de texto, preservando o nó e a seleção da tela.
6. Em terminal pequeno, mostre resumo textual e tabela compacta.

Use barras com origem zero para contagens. Em linhas, declare unidade,
intervalo de tempo e faixa do eixo. Ausência de amostra não significa zero;
descreva lacunas sem ligar períodos sem medição como se fossem contínuos.
Para valores negativos, confira o comportamento da versão escolhida e crie
um exemplo próprio: a receita de cada linguagem os rejeita intencionalmente.

## Verificações da integração

Cubra lista vazia, amostra única, valores constantes, todos os valores zero,
NaN, Infinity, rótulos longos, símbolos Unicode e muitas amostras. Confira
80×24, 110×30, 160×40 e a apresentação compacta em 40×12. Teste os temas
paletas claras e escuras do terminal, atualizações, troca de aba e encerramento
durante coleta.

O gráfico deve trazer também último valor, mínimo, máximo e unidade em
texto. Compare números do gráfico com a saída CLI/MCP do mesmo serviço.
Não conclua a integração somente porque o texto foi gerado: capture o
frame e confira recorte, alinhamento e navegação no host Termfy.
