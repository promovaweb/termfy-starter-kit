---
name: termfy-command-set
description: Implementa uma família de commands prevista na spec aberta com funções compartilhadas, tools MCP correspondentes, screen de lista e detalhe, página web proposta, testes nos quatro modos e itens da spec marcados.
---

# Implementar uma família de commands

Use esta skill para entregar juntos `resource list`, `show`, `create`,
`update` e `delete`, ou somente os verbos previstos na spec. O nome real do
recurso deve estar em inglês. Crie um arquivo `<resource>` nas pastas
existentes de commands, de tools e de telas, conforme os modos solicitados.
Esses arquivos são novos; as pastas e os registros já existem.

A navegação com `Tab` é obrigatória em toda a interface. Percorra menu, controles do conteúdo e rodapé em ordem visual, com foco visível. `Shift+Tab` percorre a ordem inversa e `Enter` ativa o controle focado. Um diálogo aberto mantém o percurso dentro dele e devolve o foco ao fechar. Teste os dois sentidos e o retorno ao início.

Apresente cada atalho visível em tamanho normal, na linha do rótulo, com negrito e contraste invertido pelo helper de atalho do kit, com o tema da tela, inclusive nas abas, no rodapé, nos botões, na ajuda, na paleta e nos diálogos. Exemplos: `1 Overview`, `r reload` e `Esc Cancel`. A tecla registrada e os comandos para copiar continuam literais.

## Linguagem do projeto

Leia `stack` em `termfy.toml`, na raiz do projeto. Sem esse arquivo,
`go.mod` indica Go e `package.json` indica Bun; com os dois presentes,
pergunte à pessoa. Abra `references/<stack>/guide.md` antes de editar: ele
traz os caminhos, as APIs e os comandos daquela linguagem. Se a pasta não
existir nesta skill, avise que a linguagem ainda não é atendida e pare.

## Leia antes

- A spec aberta em `specs/` (status `in_progress`), com Surface, Behavior,
  Design, Tasks e Tests; o `CLISPEC.md`; e `references/spec-contract.md`
  da skill `termfy-spec`.
- Os arquivos do registry de commands, do servidor MCP, do contrato de tela
  e dos componentes, os stubs de `template/` e as suítes de teste dos
  modos, listados no guide da linguagem.
- [Nomes e contratos por verbo](references/naming.md).
- [Checklist de entrega](references/checklist.md).
- As skills `termfy-cli`, `termfy-mcp`, `termfy-tui` e `termfy-config`.
  Para serviço HTTP, use também `termfy-api`.
- O padrão [lista e detalhe](../termfy-tui/references/screen-patterns.md) e
  a [checklist de qualidade da TUI](../termfy-tui/references/quality-checklist.md).

## Regras

1. Gere somente o subconjunto combinado na Surface da spec aberta. Leia
   commands, arguments, options, exit codes, dados de saída, tools,
   screens, settings e credenciais, e siga o Behavior e o Design da spec.
   Se tools ou screen faltarem na spec, revise com `termfy-spec` antes de
   adicioná-las. Não acrescente verbos por simetria.
2. Extraia funções de domínio tipadas que CLI, MCP e TUI possam chamar.
   Não faça a tool chamar o `run` do command, nem a screen executar a CLI em
   subprocesso. Formatação, confirmação e protocolo ficam nos adaptadores.
3. Use a definição de command do registry para o agrupador e para cada
   subcommand. No agrupador, declare `subcommands`; nas folhas, implemente
   `run` devolvendo `{ data, text }` e `code` somente quando necessário. Use
   o atalho de erro usage para entrada inválida e os demais atalhos de erro
   do kit para falhas previstas. Não encerre o processo nas funções
   compartilhadas.
4. Defina `description`, `examples` e `exitCodes` por verbo. Aplique defaults
   em `run`, pois o `default` da option não preenche as options recebidas.
   Não redeclare `--json`, que já é global. Leia os limites da spec.
5. Registre cada tool no servidor MCP com schema de entrada validado e
   descrição em cada campo. Acrescente `name` e `description` ao catálogo
   de `mcp --list`. Devolva `content` e `structuredContent` com os mesmos
   dados normalizados. Converta o erro de aplicação em `isError: true`, sem
   segredos.
6. Tools de gravação não abrem prompt de terminal. Declare o efeito na
   spec e na descrição. Se o contrato exigir confirmação ou `dryRun`,
   implemente-os explicitamente também na tool; não suponha que uma
   annotation do MCP executa a verificação.
7. A screen da família segue o padrão lista e detalhe de
   `references/screen-patterns.md` da skill `termfy-tui`. Use `table` para a
   coleção, com cabeçalho que ordena e linha clicável, além de
   `keyValueTable` no painel de detalhe. Declare as ações em `actions`: `n`
   cria pelo `ctx.prompt`, `return` abre o detalhe, `d` apaga com
   `ctx.confirm` e `danger: true`, `r` recarrega. Use `stateView` para os
   estados vazio, carregando e erro. Um clique na linha chama a mesma função
   da ação. `mount` retorna o elemento raiz da tela de forma síncrona.
8. Teste CLI em subprocesso, MCP com o client do SDK e TUI no renderer de
   teste com a TUI montada. Simule a tecla e o clique da mesma ação. Use
   fixtures locais controladas e a mesma expectativa de domínio nos
   quatro modos. Na web, chame a tool pela API HTTP.
9. Na web, a família já aparece na tela Tools quando as tools são
   registradas. Se a spec pedir uma página própria, use `termfy-web`.

## Passos

1. Rode `git status --short`. Relacione cada verbo e cada modo aos itens
   de Tasks e Tests da spec. Confira o contrato antes de gerar arquivos.
2. Implemente as operações compartilhadas em módulo próprio no código do
   binário, separado dos adaptadores. Se houver HTTP, crie o client com
   `termfy-api` e use o cofre e o schema de settings conforme
   `termfy-config`.
3. Crie `<resource>` na pasta de commands usando o stub de command como
   modelo. Implemente o agrupador e as folhas. Importe o agrupador e
   acrescente-o aos `subcommands` da raiz no registro de commands.
4. Crie `<resource>` na pasta de tools usando o stub de tool. Registre as
   tools espelhadas e chame a função de registro no registro geral do
   servidor MCP.
5. Crie `<resource>` na pasta de telas usando o stub de tela. Registre a
   screen no registro de telas. Caso ela possa ser aba inicial, acrescente
   seu id aos valores de `tui.initialTab` no schema de settings e de
   `--tab` no command `tui`.
6. Em `mount`, devolva um contêiner síncrono. Carregue informações em
   `onEnter`, com estados de carregamento, vazio e erro. Capture rejeições e
   descarte respostas atrasadas após `onLeave`. Quando a coleção mudar,
   atualize a `table` com `setRows` e preserve a seleção. Confira a seleção
   antes de abrir o detalhe. A screen declara `icon`. Todo elemento clicável
   chama a mesma função da ação. Em `compact`, mostre um detalhe curto abaixo
   da lista ou uma visão por vez, com ação de voltar.
7. Acrescente os testes às suítes dos quatro modos ou crie arquivos próprios
   na pasta de testes. Cubra sucesso, validação, credencial ausente, falha
   de serviço, lista vazia, navegação, clique e o efeito de cada verbo de
   gravação.
8. Atualize `docs/cli.md`, `docs/mcp.md` e `docs/tui.md`. Se houver novas
   keys ou credenciais, atualize `docs/configuration.md`. Use `termfy-docs`
   para conferir a documentação embutida.
9. Regenere o OpenCLI e rode os testes, a conferência de tipos e a
   conferência de docs. Confira `--help`, `--skill reference`, `mcp --list`
   e os frames da screen.
10. Marque `[x]` nos itens implementados e testados, editando o arquivo da
    spec em `specs/`. Não mexa na superfície do `CLISPEC.md` enquanto a
    spec está aberta: a família nova fica só na Surface da spec. Registre
    desvios em `## Notes` dela. Mantenha `in_progress` enquanto houver
    entregas pendentes. Rode a validação completa após a atualização final.
    Com todos os itens marcados, feche a spec pelo ciclo de `termfy-spec`:
    faça a conferência manual descrita em `references/spec-contract.md`
    daquela skill, aplique a Surface às tabelas do `CLISPEC.md` e troque o
    status para `done`.

## Marcos

Contrato dos verbos conferido; operações compartilhadas prontas; commands,
tools e screen registrados; testes dos quatro modos passando; OpenCLI e
documentação atualizados; itens da spec marcados e validação completa
aprovada.

## Saída

Liste verbos e modos entregues, arquivos criados ou alterados, contratos de
`data`, itens da spec marcados com `[x]` e resultados dos comandos de validação.
Inclua exemplos em texto e JSON, nomes das tools e frame da screen. Informe
pendências sem marcar funcionalidades que ainda não foram testadas.

## Compatibilidade

A versão mínima do kit e os caminhos citados de cada linguagem estão em
`references/<stack>/guide.md`. Os módulos por recurso são criados nas
pastas existentes durante a implementação.
