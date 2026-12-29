---
name: termfy-cli
description: Cria e altera comandos do CLI Termfy com opções documentadas, saída em texto e JSON, códigos de saída fixos, documentação embutida (--skill) e descrição OpenCLI.
---

# Construir e evoluir o CLI

Use esta skill para adicionar, alterar ou remover comandos, subcomandos,
argumentos e opções, ou para mudar o formato de saída e os códigos de saída.

## Linguagem do projeto

Leia `stack` em `termfy.toml`, na raiz do projeto. Sem esse arquivo,
`go.mod` indica Go e `package.json` indica Bun; com os dois presentes,
pergunte à pessoa. Abra `references/<stack>/guide.md` antes de editar: ele
traz os caminhos, as APIs e os comandos daquela linguagem. Se a pasta não
existir nesta skill, avise que a linguagem ainda não é atendida e pare.

## Leia antes

- A spec aberta em `specs/` (status `in_progress`): a entrada de
  `## Surface`, o Behavior (como o command funciona), o Design (como o
  código deve ser feito) e os itens `#termfy-cli` de Tasks e Tests. A
  seção Surface do `CLISPEC.md` mostra o que já foi entregue. Se nenhuma
  spec aberta cobrir o pedido, rode a skill `termfy-spec` antes de
  continuar.
- `docs/cli.md` e `docs/exit-codes.md`.
- Os tipos do registry e o command de exemplo completo com subcomandos,
  listados no guide da linguagem.
- `references/command-contract.md`: regras que todo comando cumpre.
- `references/text-json-output.md`: envelope JSON, stdout e stderr.
- `references/opencli.md` e `references/opencli/schema-draft.json` quando a
  mudança tocar a árvore pública de comandos.

## Regras que não mudam

1. Toda opção e todo argumento têm `description`. A descrição diz o efeito,
   os valores aceitos e o padrão. Ela alimenta `--help`, `--skill` e
   `--opencli` ao mesmo tempo.
2. `run` devolve `{ data, text }`. `data` é serializável e estável;
   `text` é para pessoas. Nunca monte JSON à mão no `text`.
3. Falhas previstas lançam o erro de aplicação com o código da família
   certa, pelos atalhos usage, config, credentials, network, notFound e
   permission. Nunca encerre o processo dentro de um comando.
4. Segredos nunca entram por argumento. Use a leitura de segredo do kit
   (prompt sem eco) ou `--stdin` e grave no cofre. Para consumir uma API,
   leia a credencial do cofre pelo nome.
5. Comandos com interação recebem `interactive: true`. Esse campo descreve
   a interface e não verifica TTY. Implemente a verificação em `run` e,
   quando aplicável, declare e trate `--stdin` ou `--yes`. A TUI exige TTY
   e não oferece uma alternativa não interativa.
6. Stdout só recebe dados. Progresso e avisos vão para o stderr do
   contexto.
7. `completion <shell>` e `--opencli` são gerados do registry: um command novo
   aparece neles sem trabalho extra. `doctor` confere o ambiente; se o
   command novo depender de algo do ambiente (binário externo, pasta),
   acrescente a verificação no command `doctor`.
8. O parâmetro `--skill` continua imprimindo toda a documentação embutida.
   Se o comando novo merecer explicação além da referência gerada, escreva
   em `docs/cli.md`; o texto entra no binário no próximo build. O topic
   `--skill reference` devolve só a referência gerada do registry.

## Passos

1. Rode `git status --short`.
2. Copie o stub de command de `template/command/` para a pasta de commands
   e ajuste os imports para o novo local.
3. Preencha a definição com os nomes da Surface e implemente `run`
   seguindo o Behavior e o Design da spec.
4. Registre no registro de commands.
5. Escreva ou ajuste o teste de CLI em subprocesso real e, para lógica
   pura, um arquivo de teste próprio.
6. Regenere o OpenCLI e revise o diff de `docs/opencli.json`.
7. Rode a validação completa.
8. Atualize `docs/cli.md` quando o comando trouxer conceito novo. A pasta `docs/`
   é a documentação do próprio projeto e entra no binário pelo `--skill`.

## Itens da spec

Ao começar, troque `Status:` para `in_progress` na spec e na linha dela no
índice do `CLISPEC.md`. Ao concluir e testar cada entrega, marque `[x]` no
item da spec, editando o arquivo em `specs/`. Item novo entra no fim de
Tasks ou Tests, com a tag `#termfy-cli`. Se o escopo mudar, revise Surface,
Behavior, Design e o texto do item com `termfy-spec` e registre a alteração
em `## Notes` da spec. Não mexa na superfície do `CLISPEC.md` enquanto a
spec está aberta: o command novo fica só na Surface da spec. Relate
separadamente as pendências de outras entregas. Ao concluir o escopo
inteiro, rode a validação completa e exija saída 0. Com todos os itens
marcados, feche a spec pelo ciclo de `termfy-spec`: faça a conferência
manual descrita em `references/spec-contract.md` daquela skill, aplique a
Surface às tabelas do `CLISPEC.md` e troque o status para `done`.

## Marcos

Comando registrado e `--help` exibindo-o; testes verdes; `opencli.json`
regenerado; documentação ajustada.

## Saída

Liste arquivos criados ou alterados, comandos de validação executados com o
resultado e exemplos de uso do comando novo em texto e `--json`.

## Compatibilidade

A versão mínima do kit e os caminhos citados de cada linguagem estão em
`references/<stack>/guide.md`. Caminhos comuns citados:
`template/command/`, `docs/cli.md`, `docs/exit-codes.md` e
`docs/opencli.json`.
