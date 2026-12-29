# Consultas para a revisão

Execute na raiz do starter kit ou do projeto derivado. Guarde o exit code de
cada comando. `rg` retorna 1 quando não encontra correspondências; isso não
é uma falha da aplicação. As buscas localizam candidatos e não provam,
sozinhas, que o comportamento esteja correto. Confirme cada achado no código.

As buscas de cada seção, com os caminhos e as APIs da linguagem, estão em
`references/<stack>/guide.md`, com os mesmos títulos de seção. Esta
referência diz o que conferir; o guide diz como buscar.

## Escopo e itens da spec

Troque `0002` pelo número da spec sob revisão.

```bash
git status --short
git diff --stat
git diff
git diff --cached
rg -n '^Status:|^- \[[xX ]\]' specs/0002-*.md
rg -n '^Status:' specs
```

Rode também a conferência de tipos e os testes do kit.

Para cada item `[x]` de Tasks e Tests, localize um teste que exercite sua
entrega e confira que passou nesta revisão. Procure testes ignorados ou
limitados a um caso só.

Um item marcado sem teste pertinente é achado mesmo quando a suíte passa.
Confira na spec a linha `Status:` com um dos valores `draft`,
`in_progress`, `done` ou `archived`, as seções na ordem do contrato e a tag
da skill responsável no fim de cada tarefa. Front matter YAML, IDs de item entre chaves
nos itens, itens marcados no `CLISPEC.md` em vez da spec, trabalho
pendente no `CLISPEC.md` ou seção `## Checklist` nele também são achados.

## Behavior, Design e fechamento

Confira o caminho e o conteúdo de cada arquivo de configuração próprio do
binário. Verifique a extensão `.toml` e a leitura do conteúdo como TOML.

Leia o Behavior e confronte cada fluxo, saída em texto e em `--json`,
mensagem de erro, exit code, tecla e tool com o código e os testes. Leia o
Design e confira os arquivos criados, a camada de cada função, as funções
compartilhadas entre CLI, MCP e TUI e as dependências novas. Confira que
cada item de Surface da spec existe no código com o nome, as options, o
`data`, os exit codes e as credenciais descritos. A spec pode ser fechada
quando Goal, Behavior e Design têm texto, todos os itens estão `[x]` e a
conferência manual abaixo não acha divergências. Relate essa condição sem
fechar a spec, pois o fechamento grava o `CLISPEC.md`.
Leia também arquivos novos apontados por `git status`, pois `git diff` não
mostra seu conteúdo. Não rode a validação completa nesta revisão, pois
inclui build; execute suas verificações sem geração de artefatos
separadamente.

## Conferência manual do CLISPEC.md

Nenhum script lê `CLISPEC.md` nem `specs/`. Confronte os documentos com o
código pela leitura. As buscas do guide listam os nomes do lado do código:
commands, screens, tools, resources e prompts, keys de settings,
credenciais lidas do cofre, `CREATE TABLE` e `ALTER TABLE`, e `ls specs`.

- Cada linha de Commands, Screens, MCP e Settings do `CLISPEC.md` existe no
  registry, no registro de telas, no servidor MCP e no schema de settings,
  e nada entregue falta nas tabelas.
- Options, exit codes e `data` de cada command batem com o registry e com
  `docs/cli.md`.
- Cada credencial lida do cofre pelo código aparece em Credentials, com os
  commands e tools que a usam. Credencial listada sem leitura no código
  também é achado.
- Quando há banco, cada tabela das migrations aparece em `### Storage` com
  colunas, tipo, chave primária e `NOT NULL` iguais aos dos `CREATE TABLE` e
  `ALTER TABLE` lidos em ordem.
- O índice `## Specs` tem uma linha por arquivo de `specs/`, com título e
  status iguais aos da spec. Spec `done` tem Surface aplicada ao
  `CLISPEC.md` e uma linha datada em Notes.
- A linha abaixo do título traz `bin` e `description` iguais aos dos
  metadados do binário.

## Descriptions e registry

Percorra commands, options e arguments sem chamar `run` e falhe quando
algum não tiver `description`, incluindo as options globais. Rode a
conferência do OpenCLI.

O `argument` interno de uma option usa a description da própria option;
não exija um campo ausente da definição de option. Confira a definição de
command, `run`, `data` e `text` no registry. Para tool, leia o registro da
tool e as descriptions dos campos do schema de entrada.

## Exit codes

Leia a tabela de exit codes do kit e busque encerramentos de processo,
atribuições de exit code, campos `code`, criação de erro de aplicação,
listas `exitCodes` e o uso dos atalhos de erro.

Confira se cada saída usa a família declarada na tabela de exit codes. Um
número literal no command exige revisão; não invente uma família local.
Diferencie exit code do processo de status HTTP ou campo de domínio. Leia as
funções de erro do kit, por exemplo o erro de rede, antes de sugerir troca.

## Credenciais e canais de saída

Busque leituras do cofre e de segredos, `reveal` e `masked`, escritas em
stdout e stderr, serializações, `structuredContent`, `content:` e erros
lançados, no código e nos testes.

Siga o valor desde a leitura do cofre até cada consumidor. Confira ausência
em log, erro, JSON sem `--reveal`, resposta MCP e frame TUI. Teste com
marcador sintético e procure sua presença nos canais capturados, sem usar o
cofre real. Apenas citar a máscara não comprova ausência do segredo. Não
mostre um valor real encontrado, nem execute buscas que leiam a
configuração pessoal.

## Stdout do MCP

Busque escritas em stdout no código, os imports e registros alcançados pelo
servidor MCP e rode o teste de MCP do kit.

Siga imports e callbacks desde o servidor MCP, inclusive coletores
compartilhados de CLI. Qualquer escrita em stdout em trecho alcançado pelo
MCP pode contaminar o JSON-RPC. Escrita em stderr não contamina, mas também
precisa ser conferida quanto a segredos. Mensagens do protocolo escritas
pelo SDK não são logs da aplicação.

## Cores da TUI

Busque cores hex, RGB e HSL fora do arquivo de tema, atributos de cor nas
telas e a construção das cores no próprio tema.

Inspecione também nomes de cor literais e variáveis locais apontadas pelas
buscas. Cores de screens e componentes devem vir do arquivo de tema. Não
confunda essa regra com as sequências ANSI da formatação do CLI.

No tema `terminal`, cada cor sai de um slot ANSI ou das cores padrão de
texto e fundo do terminal. Reprove cores RGB fixas na TUI.

## Ações, clique e ícones da TUI

Busque `actions` e teclas, elementos clicáveis e eventos de mouse, ícones,
o uso de `ctx.layout`, os diálogos (`confirm`, `prompt`, `choose`) com
`danger`, `secret` e `validate`, `watch()`, pausa, timers e `motion`, e os
tamanhos do renderer de teste.

- Cada comando de uma screen está em `actions`, com `keys` preenchido,
  `description` curta e `icon`, para entrar no help e na paleta (`Ctrl+K`).
- Cada elemento clicável usa o helper de clique do kit e chama a mesma
  função de uma ação, não uma cópia da lógica.
- O rótulo de cada aba mostra o número e o ícone de `Screen.icon`.
- Nenhum glifo de ícone fixo fora do arquivo de ícones. As screens usam
  `ctx.icons` e o helper de ícone com texto.
- A tela compõe para `ctx.layout()` e trata `wide`, `medium` e `compact`, sem
  medida fixa de coluna.
- Entrada de um ou dois campos usa `ctx.prompt`, `ctx.choose` e
  `ctx.confirm`; não há tela de formulário improvisada. Efeito destrutivo usa
  `danger: true`. Valor oculto usa `secret: true`.
- A tela declara `watch()` para cada arquivo que lê. Timers e assinaturas
  param em `onLeave` e em `onPause`.
- Cada estado (vazio, carregando, erro) mostra texto próprio; o erro oferece
  ação de tentar de novo.
- O frame de um diálogo com `secret` não contém o valor digitado, no toast
  nem em `ctx.status`.
- Os testes capturam frames em 60×16, 80×24 e 120×32 e cobrem `confirm`
  aceito e negado, `prompt` com `validate`, a paleta, o clique na linha de
  `table` e o segredo fora do frame.

## Modo web

Confira que toda tool que grava declara as `annotations` e recusa um token
com apenas `read`, que cada rota nova exige login e escopo, e que nenhuma
resposta traz valor de credencial. Páginas novas precisam caber em 360, 768 e
1280 px, sem conteúdo cortado.

## Documentação e idioma

Rode a conferência de docs e as buscas de termos vetados em `docs/` e de
português no código.

A lista literal no comando de busca é material de auditoria, não prosa para
reutilizar nos docs. Inspecione a prosa de `docs/`, excluindo código citado
quando necessário. Leia strings, comentários, docstrings e identificadores
do código, inclusive os sem acento que a busca não detecta. Termos como
`data`, `global` e `terminal` também existem em inglês; não os sinalize por
aparência. Documentação embutida importada como texto pode estar em
português.

A conferência de docs confirma cobertura automática, mas não garante
idioma, clareza ou correspondência de cada exemplo ao comportamento real.
Confira os nomes contra o schema de settings, o registry e o catálogo, não
apenas contra o texto.

## Encerrar sem editar

```bash
git status --short
git diff --stat
```

Compare com o estado inicial. Não execute formatadores, correções
automáticas, a geração do OpenCLI ou comandos de publicação. Relate
alterações inesperadas sem revertê-las. Escreva os achados conforme
`severity.md`, com linha real e correção sugerida, e liste as verificações
que não puderam concluir.
