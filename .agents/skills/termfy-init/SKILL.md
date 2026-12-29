---
name: termfy-init
description: Prepara o starter kit do Termfy pelo agente e mantém suas skills instaladas, com conferência da identidade, dos quatro modos e da compatibilidade.
---

# Preparar o projeto e manter suas skills

Use esta skill para fazer o setup de um projeto derivado do Termfy ou para
instalar, atualizar e reparar suas skills. Conduza o trabalho pelo agente.
Execute os comandos necessários internamente; não transfira ao usuário uma
sequência de comandos para realizar o setup ou a manutenção.

## Linguagem do projeto

Leia `stack` em `termfy.toml`, na raiz do projeto. Sem esse arquivo,
`go.mod` indica Go e `package.json` indica Bun; com os dois presentes,
pergunte à pessoa. Abra `references/<stack>/guide.md` antes de editar: ele
traz os caminhos, as APIs e os comandos daquela linguagem. Se a pasta não
existir nesta skill, avise que a linguagem ainda não é atendida e pare.

## Escolha o modo

- **Setup:** o repositório foi criado a partir do starter kit e ainda precisa
  receber a identidade do produto. Siga os passos de setup.
- **Manutenção das skills:** o projeto já existe e a solicitação trata de
  instalar, atualizar ou reparar as skills. Siga somente a manutenção.
  Preserve a identidade, o `CLISPEC.md`, as specs, o código e o histórico
  de versões.

Informe o modo escolhido e os arquivos que pretende conferir. Pergunte
somente quando a solicitação não permitir distinguir os dois modos.

## Leia antes

- `AGENTS.md` do repositório.
- `docs/customize-template.md` e `docs/architecture.md`.
- `references/checklist.md` desta skill.

## Entrada do setup

Pergunte, se não vier no pedido: nome do executável (minúsculas, números e
hífen), título legível, descrição em uma frase, autor, URL do repositório e
site. O nome do executável define a pasta `~/.<bin>/`, o prefixo das
variáveis `<BIN>_HOME` e `<BIN>_MASTER_KEY` e o esquema das URIs MCP.

## Passos do setup

1. Rode `git status --short` e preserve mudanças locais.
2. Instale as dependências do kit.
3. Rode o bootstrap do kit com todos os campos conhecidos: nome, título,
   descrição, autor, repositório e site.

   O bootstrap não mexe em `CLISPEC.md` nem em `specs/`: o starter kit não
   traz nenhum dos dois. O projeto novo começa sem specs, e a primeira
   criada pela `termfy-clispec` recebe o número 0001.

4. Execute a manutenção das skills descrita abaixo e retome o setup depois
   que a instalação e a compatibilidade forem conferidas.

5. O bootstrap não cria `CLISPEC.md` nem regenera `docs/opencli.json`.
   Regenere o OpenCLI e passe para a skill `termfy-clispec`, que
   entrevista a pessoa, escreve o primeiro `CLISPEC.md` com a visão macro
   do produto, alinha `bin` e `description` aos metadados do binário e
   grava os arquivos das specs iniciais em `specs/`. A `termfy-spec`
   detalha depois a primeira spec. Sem `CLISPEC.md` e spec, as demais
   skills não têm o que implementar.
6. Confira a identidade nos modos do binário em desenvolvimento:
   `--version`, `about --json`, `mcp --list` e, na web, `/healthz` com o
   servidor aberto numa pasta de dados temporária.

   A TUI só abre em terminal interativo. Se o ambiente não tiver TTY, use o
   teste de frame da TUI, que monta a interface no renderer de teste.

7. Rode a validação completa. Ela encadeia conferência de tipos, testes,
   conferência das skills instaladas, conferência de `docs/opencli.json`,
   cobertura da documentação embutida e build. Ela não lê `CLISPEC.md` nem
   `specs/`; a conferência desses arquivos com o código é manual, feita pela
   `termfy-spec` e pela `termfy-review`.
8. Reescreva a seção inicial de `README.md` com o propósito do produto e
   apague o trecho sobre o template. Mantenha as seções de instalação, modos,
   configuração e release.
9. Relate o resultado do setup. Encaminhe publicação para `termfy-release`
   somente quando houver solicitação explícita; setup não autoriza commit,
   push, tag ou GitHub Release.

## Manutenção das skills

1. Confira o Git, a versão nos metadados do binário, `.agents/skills/` e
   `skills-lock.json`. Preserve alterações locais nas skills e informe
   qualquer arquivo que seria sobrescrito antes de prosseguir.
2. Leia os comandos de instalação, atualização e conferência de skills do
   projeto. Confirme que a origem do Termfy é
   `https://github.com/promovaweb/termfy` e que há acesso ao repositório.
3. Antes da execução, confira se esses comandos alcançam outras
   bibliotecas. Nesse caso, restrinja a operação ao Termfy usando as opções
   documentadas pela ferramenta instalada. Quando a instalação contiver
   somente Termfy, use o comando de atualização para atualizar ou o de
   instalação para instalar e reparar. Preserve as bibliotecas alheias à
   solicitação.
4. Execute a conferência de skills e leia os avisos de compatibilidade.
   Confira os links dos agentes, as origens no lock e o diff resultante.
   Não declare compatibilidade se a faixa do starter kit divergir.
5. Reabra os arquivos atualizados antes de continuar outra tarefa. Ao concluir
   uma manutenção isolada, relate as skills alteradas e encerre. Não execute
   o bootstrap, não renomeie o binário e não recrie o `CLISPEC.md` nem as
   specs.

## Marcos de progresso

Informe ao usuário quando: o bootstrap terminar, as skills estiverem
atualizadas, a `termfy-clispec` gravar o `CLISPEC.md`, a validação completa
passar e o README estiver reescrito. Em cada marco, liste os arquivos
alterados.

## Saída

Relate nome do binário, caminhos de dados, origem das skills instaladas
(`skills-lock.json` registra origem e hash, não uma versão SemVer), comandos
conferidos, testes executados e o que ficou pendente. Se apenas a preparação
terminou, informe isso; não declare o produto validado com a validação
completa falhando.

## Compatibilidade

A versão mínima do kit e os caminhos citados de cada linguagem estão em
`references/<stack>/guide.md`. Em todos os kits, o projeto novo não traz
`CLISPEC.md` nem `specs/`, e `docs/customize-template.md` existe.
