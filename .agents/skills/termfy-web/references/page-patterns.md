# Padrões de página

Escolha um padrão pela tarefa da pessoa. Todos começam pelo cabeçalho do kit,
com título, uma linha de propósito e as ações principais à direita.

## Lista e detalhe

Para uma coleção: pedidos, chamados, arquivos.

- Filtro no alto, contagem de itens e tabela com cabeçalho que ordena.
- A linha abre o detalhe num painel lateral, no endereço da página, para o
  link poder ser compartilhado.
- Criar e editar usam diálogo com formulário curto; apagar pede confirmação.
- Abaixo de 768 px, cada linha vira um cartão com os dois ou três campos que
  identificam o item.

Equivale à tela de lista e detalhe da TUI: os mesmos campos, na mesma ordem.

## Painel de acompanhamento

Para estado e números: saúde de serviços, consumo, fila.

- O que pede atenção vem primeiro. Estado sempre com símbolo, cor e palavra.
- Cada número traz a unidade, o período e o caminho para a lista que o
  explica.
- Mostre a hora da última atualização e uma ação de atualizar. Atualização
  automática para quando a aba do navegador fica escondida.

## Formulário de execução

Para uma operação com vários campos que a tela Tools deixaria difícil.

- Campos na ordem em que a pessoa pensa, com valor inicial seguro e ajuda
  curta. O erro aparece ao lado do campo.
- Operação que altera dados mostra antes um resumo do que vai acontecer.
- O botão fica ocupado durante o envio e o segundo clique não repete a
  operação. O resultado substitui o formulário e oferece fazer outra.

## Assistente em passos

Para conectar um serviço ou importar dados.

- Poucos passos, com o total visível e volta sem perder o que foi digitado.
- Cada passo confere o que recebeu antes de avançar.
- O último passo prova que funcionou, com dado real.

## Quando a tela Tools basta

Costuma bastar quando a operação é avulsa, tem até três campos simples,
devolve um resultado curto e ninguém precisa acompanhá-la. Exemplo de linha na spec:

```markdown
### Web

- `cache_clear`: tela Tools. Operação avulsa, sem campos.
```
