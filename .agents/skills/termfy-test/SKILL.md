---
name: termfy-test
description: Escreve e mantém testes para CLI, MCP, TUI, modo web e configuração do Termfy a partir dos itens de Tests da spec aberta, antes de concluir suas entregas.
---

# Testar os modos do binário

Use esta skill para acrescentar testes, reproduzir uma falha ou atualizar
assertions após uma mudança de contrato. Trabalhe no starter kit ou no
projeto derivado, não no repositório do framework.

A navegação com `Tab` é obrigatória em toda a interface. Percorra menu, controles do conteúdo e rodapé em ordem visual, com foco visível. `Shift+Tab` percorre a ordem inversa e `Enter` ativa o controle focado. Um diálogo aberto mantém o percurso dentro dele e devolve o foco ao fechar. Teste os dois sentidos e o retorno ao início.

Apresente cada atalho visível em tamanho normal, na linha do rótulo, com negrito e contraste invertido pelo helper de atalho do kit, com o tema da tela, inclusive nas abas, no rodapé, nos botões, na ajuda, na paleta e nos diálogos. Exemplos: `1 Overview`, `r reload` e `Esc Cancel`. A tecla registrada e os comandos para copiar continuam literais.

## Linguagem do projeto

Leia `stack` em `termfy.toml`, na raiz do projeto. Sem esse arquivo,
`go.mod` indica Go e `package.json` indica Bun; com os dois presentes,
pergunte à pessoa. Abra `references/<stack>/guide.md` antes de editar: ele
traz os caminhos, as APIs e os comandos daquela linguagem. Se a pasta não
existir nesta skill, avise que a linguagem ainda não é atendida e pare.

## Leia antes

- `AGENTS.md`, `CLISPEC.md` e `docs/architecture.md`.
- A spec aberta em `specs/NNNN-slug.md`: o Behavior diz o
  que cada teste confere, e cada item de `## Tests` é um teste de aceite a
  escrever. Leia o código alterado antes de escolher os casos. Uma
  funcionalidade fora da spec precisa passar por `termfy-spec` antes de ser
  implementada.
- Os testes de CLI, MCP, TUI, web ou configuração do kit, conforme a área,
  listados no guide da linguagem.
- [patterns.md](references/patterns.md) para copiar o exemplo do modo usado.
- [coverage.md](references/coverage.md) para conferir a cobertura da entrega.

## Regras

1. Mantenha um arquivo por área na pasta de testes. Use nomes de arquivos,
   testes, variáveis, comentários e mensagens em inglês. Não misture testes
   de CLI, MCP e TUI num arquivo de domínio sem necessidade.
2. Rode a CLI em subprocesso a partir do entry point, com `<BIN>_HOME`
   apontando para uma pasta temporária e `NO_COLOR=1`. Confira o exit code
   de cada chamada, inclusive comandos de preparo, antes de interpretar a saída.
3. Use os exit codes da tabela do kit. Teste o contrato público do `run` de
   cada command, incluindo `data` e `text`, sem copiar a implementação nas
   assertions.
4. Use o client e o transporte stdio do SDK para MCP. Testes MCP não
   dependem de rede, conta externa ou credencial real. Para tools de rede,
   forneça respostas locais controladas no transporte da aplicação.
5. Monte a TUI no renderer de teste. Pressione teclas pelo simulador de
   teclado, renderize novamente e confira o frame capturado em caracteres.
   Capture um frame em 60×16, 80×24 e 120×32. Evite snapshots de todo o
   frame quando um trecho e uma transição bastam. Cubra diálogos, paleta e
   clique na linha de `table` conforme [coverage.md](references/coverage.md).
6. Use fixtures sintéticas sem segredos reais. Remova `<BIN>_MASTER_KEY`
   do ambiente do subprocesso, salvo quando testar essa variável. Testes
   de config e TUI restauram as variáveis do processo ao fim, mesmo em
   falha.
7. Feche subprocessos, clientes e renderers mesmo quando uma assertion falhar.
   Remova apenas a pasta temporária criada pelo teste. Casos que mudam as
   variáveis de ambiente do processo não rodam em paralelo.
8. No modo web, teste a API pelo servidor real numa pasta temporária: sem
   login (401), sem o escopo exigido (403), entrada inválida e sucesso. Tool
   que grava recusa um token com apenas `read`. Confira cada página nova no
   navegador em 360, 768 e 1280 px, sem conteúdo cortado nem erro no console.
   Os comandos estão no guide da `termfy-web`.
9. Não enfraqueça uma assertion para obter verde. Se o contrato falhar,
   descreva a falha; altere produção apenas quando isso fizer parte do pedido.

## Passos

1. Rode `git status --short` e delimite a entrega pela tarefa da spec
   com a tag `#termfy-test` ou pela tarefa de implementação que pede o teste.
2. Relacione cada item de `## Tests` da spec a pelo menos um teste e cada
   comportamento alterado aos casos de sucesso, falha e limite aplicáveis
   em `references/coverage.md`.
3. Escreva os testes na área correspondente usando `references/patterns.md`.
   Para uma correção, reproduza primeiro a falha com uma assertion observável.
4. Rode os arquivos alterados, um por vez. Depois rode a conferência de
   tipos e a suíte inteira para conferir a integração.
5. Rode a validação completa. Distingua falha da entrega de problemas já
   presentes; informe comandos que não puderam concluir.
6. Se a entrega estiver concluída e seus testes passarem, troque `[ ]` por
   `[x]` na tarefa e nos itens de `## Tests` cobertos, no arquivo da spec.
   Não marque nada no `CLISPEC.md` nem mude o status para `done`; isso é
   do fechamento da spec em `termfy-spec`. Um teste
   isolado verde não conclui outros itens. Se o pedido for apenas testes, relate ao responsável
   pela implementação o item apto a ser marcado.

## Marcos

Itens de Tests da spec cobertos; dados temporários isolados; recursos
fechados; testes e conferência de tipos verdes; itens marcados na spec
compatíveis com a entrega.

## Saída

Liste arquivos alterados, comportamentos cobertos, comandos executados e
quantidades de testes que passaram ou falharam. Cite o texto das tarefas e dos itens de Tests
relacionados e as limitações restantes. Não imprima valores reais de credenciais.

## Compatibilidade

A versão mínima do kit e os caminhos citados de cada linguagem estão em
`references/<stack>/guide.md`. Caminhos comuns citados: `specs/`,
`CLISPEC.md` e `docs/architecture.md`.
