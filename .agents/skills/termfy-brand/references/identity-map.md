# Mapa da identidade

Onde cada dado fica em cada linguagem está no guide da stack
(`references/<stack>/guide.md`). Os consumidores são os mesmos em todos os kits.

| Dado | Quem lê |
| --- | --- |
| `bin` | `manifest.bin`: pasta `~/.<bin>/`, prefixo `<BIN>_HOME` e `<BIN>_MASTER_KEY`, esquema `<bin>://`, nome do servidor MCP, `--version`, usage do `--help`, completion |
| `title` | título da janela do terminal (com a aba ativa), cabeçalho da TUI, logotipo opcional em fonte ASCII na aba About, `about`, `info.title` do OpenCLI, título da tool `operate` |
| aba ativa | título da janela do terminal, ao lado do título do manifest |
| `description` | `--help`, cabeçalho da TUI, aba About, `about`, `info.summary` do OpenCLI, `instructions` do servidor MCP |
| `version` | `--version`, `about`, aba About, `info.version` do OpenCLI, versão do servidor MCP |
| `author` | `about`, aba About, `info.contact.name` do OpenCLI |
| `site` | `about`, aba About, `info.contact.url` do OpenCLI |
| `repository` | `about`, aba About; a URL do repositório nos metadados acompanha |
| `license` | `about`, aba About, `info.license` do OpenCLI |
| `framework` | documentação; não aparece no binário |
| créditos | `about`, aba About, tool MCP `about` |
| paleta | toda a TUI, por nome de papel |
| glifos | cabeçalho, listas e estados da TUI |
| ícones de papel | abas, painéis, botões, help e mensagem de `notify` |
| padrões seguidos | painel "Standards" da aba About |

## O que o rename do kit não toca e esta skill cuida

Créditos, paleta, glifos, ícones de papel, painel "Standards", `license`, os
campos de identidade do `CLISPEC.md` (título, `bin` e `description`), o
logotipo opcional em fonte ASCII da aba About e qualquer texto do
`README.md` além das substituições literais do nome anterior. A superfície,
o índice `## Specs` e os arquivos de `specs/` não mudam com a identidade.

## Paleta: papéis e uso

| Papel | Uso |
| --- | --- |
| `background`, `surface`, `surfaceHigh` | fundo geral, painéis, aba ativa e caixa de ajuda |
| `border`, `borderActive` | borda normal e do painel em foco |
| `text`, `textDim`, `textStrong` | valor, rótulo, título |
| `accent`, `accentSecondary` | ativo e ação; links e origens externas |
| `ok`, `warn`, `error` | estado, sempre com texto ao lado |
| `barBackground`, `barText`, `keyBackground`, `keyText` | barra inferior |

Para uma cor de marca: `accent` recebe a cor principal; `accentSecondary` a
segunda cor ou uma variação mais clara; `borderActive` e `keyBackground`
costumam acompanhar `accent`. Confira o contraste de `text` sobre `surface`
e de `keyText` sobre `keyBackground`.

No tema `terminal`, a marca não usa hex. A escolha é o slot ANSI de cada
papel, por exemplo `accent` no slot cyan. O terminal pinta com o tema dele.
Cada papel deve apontar para uma cor do terminal.
