---
name: termfy-brand
description: Ajusta a identidade do binário em um só lugar (nome, título, descrição, autor, site, repositório, créditos, paleta da TUI) e os dados exibidos em --version, about, na aba About, no OpenCLI e no servidor MCP.
---

# Ajustar a identidade do binário

Use esta skill quando a pessoa pedir para mudar como o binário se apresenta:
nome do executável, título, descrição, autor, links, licença, créditos,
cores da TUI ou o que a aba About e o command `about` mostram. O rename
inicial do kit cuida da primeira troca de nome; esta skill cuida de tudo que
vem depois e do que o rename não toca.

## Linguagem do projeto

Leia `stack` em `termfy.toml`, na raiz do projeto. Sem esse arquivo,
`go.mod` indica Go e `package.json` indica Bun; com os dois presentes,
pergunte à pessoa. Abra `references/<stack>/guide.md` antes de editar: ele
traz os caminhos, as APIs e os comandos daquela linguagem. Se a pasta não
existir nesta skill, avise que a linguagem ainda não é atendida e pare.

## Leia antes

- `AGENTS.md` do repositório.
- `references/identity-map.md`: cada dado de identidade e quem o consome.
- Os arquivos de metadados, manifest, tema, shell da TUI e aba About
  listados no guide da linguagem.
- `CLISPEC.md`: a identidade fica no título `# <title>` e na linha logo
  abaixo dele, com o `bin` e a `description`. As specs de `specs/` não
  guardam identidade.

## Regras

1. Identidade tem uma fonte: os metadados do binário (`bin`, `title`,
   `author`, `site`, `repository`, `framework`, mais `name`, `version`,
   `description` e `license`). O manifest lê dali; `--version`, `about`, a
   aba About, o OpenCLI (`info`) e o nome do servidor MCP leem do manifest.
   Não duplique valores em outro arquivo.
2. Créditos vivem no manifest: nome, papel e URL. Acrescente dependências
   relevantes do projeto; não remova o runtime, a biblioteca de TUI e o SDK
   de MCP enquanto o binário os usar.
3. Mudar `bin` é um rename: use o rename do kit, que reescreve os
   metadados, `.env.example`, `README.md`, `AGENTS.md`, `CHANGELOG.md` e
   workflows. Depois ajuste o título e a linha do `bin` no `CLISPEC.md`, sem
   tocar na superfície nem no índice `## Specs`, e acrescente a mudança às
   Notes dele. A pasta `~/.<bin>/`, o prefixo `<BIN>_` e o esquema
   `<bin>://` mudam junto; avise a pessoa que dados antigos ficam na pasta
   antiga.
4. `description` é uma frase em inglês, sem ponto final duplicado, e aparece
   no `--help`, no cabeçalho da TUI e no OpenCLI. Mantenha abaixo de 80
   caracteres para caber no cabeçalho.
5. Cores entram só no arquivo de tema, na paleta do terminal, com nomes de
   papel. Uma cor de marca entra como `accent` (e `accentSecondary` quando
   houver duas), nunca como novo campo usado por uma screen só. No tema
   `terminal`, a identidade de cor é a escolha do slot ANSI do papel, por
   exemplo `accent` no slot cyan, nunca um hex. Mantenha contraste mínimo
   4.5:1 entre `text` e `surface`.
6. A aba About e o command `about` mostram os mesmos dados, coletados por
   uma função única do command `about`. Um campo novo entra nessa função e
   nas duas superfícies.
7. O cabeçalho da TUI usa o glifo `▌` mais o título. O título da janela do
   terminal mostra o título do manifest com a aba ativa, não um nome fixo. A
   aba About pode mostrar o logotipo em fonte ASCII, montado a partir do
   título do manifest, no layout `wide` e só quando as linhas couberem; fora
   disso ela usa o título normal. Nenhum logo em ASCII fica fixo no código.
   Os ícones de papel das abas, painéis, botões e mensagens ficam no arquivo
   de ícones, separados dos glifos de marca.
8. Depois de qualquer mudança: regenere o OpenCLI (o `info` muda) e rode a
   validação completa. Confira à mão que o título, o `bin` e a `description`
   do `CLISPEC.md` batem com os metadados.

## Passos

1. Rode `git status --short` e `about --json` no binário em
   desenvolvimento para ver o estado atual.
2. Confirme com a pessoa cada campo que muda: `bin`, `title`,
   `description`, `author`, `site`, `repository`, `license`, créditos,
   paleta. Mostre o valor atual e o proposto lado a lado.
3. Aplique nos metadados e, para créditos e paleta, no manifest e no tema.
4. Se `bin` mudou, rode o rename do kit e ajuste `CLISPEC.md`.
5. Regenere o OpenCLI e rode a validação completa.
6. Confira as superfícies: `--version`, `about`, o começo do `--help`, o
   título da janela do terminal ao abrir a TUI, a aba About no teste de
   frame da TUI (ou a TUI aberta em terminal) e `mcp --list`.
7. Registre a mudança em `CHANGELOG.md` do projeto.

## Marcos

Campos confirmados; metadados e manifest ajustados; superfícies
conferidas; validação verde.

## Saída

Liste os campos alterados com valor anterior e novo, os arquivos tocados e
as superfícies conferidas. Lembre a pessoa do rename da pasta `~/.<bin>/`
quando `bin` mudou.

## Compatibilidade

A versão mínima do kit e os caminhos citados de cada linguagem estão em
`references/<stack>/guide.md`. Caminho comum citado: `CLISPEC.md`.
