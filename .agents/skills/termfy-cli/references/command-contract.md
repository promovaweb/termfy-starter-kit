# Contrato de um comando

Um comando é uma definição no registro de commands do kit, com os campos
abaixo. O tipo e o código de cada linguagem estão em `bun/guide.md`, seção
"Contrato de um comando".

| Campo | Obrigatório | Uso |
| --- | --- | --- |
| `name` | sim | minúsculas, sem espaços; aparece em `--help` e no OpenCLI |
| `description` | sim | uma linha, começa com verbo no presente |
| `longDescription` | não | parágrafos para o `--help` do próprio comando |
| `aliases` | não | nomes alternativos; evite mais de um |
| `arguments` | não | posicionais; só o último pode ser `variadic` |
| `options` | não | `--name` longo; `aliases` para curtos; `argument` quando recebe valor |
| `subcommands` | não | comandos agrupadores não têm `run` |
| `examples` | recomendado quando há `run` | linhas completas começando pelo binário |
| `exitCodes` | quando há famílias adicionais | famílias além de 0, 1 e 2 |
| `interactive` | quando há interação | metadado OpenCLI; `run` verifica TTY |
| `hidden` | não | some do `--help` e do OpenCLI |
| `run` | sim em comandos finais | recebe o contexto e devolve o resultado, direto ou assíncrono |

## Contexto

O contexto traz `args` (os posicionais validados), `options` (as opções
pelo nome longo sem o prefixo `--`: `--no-color` vira a chave `no-color`),
`json` (o formato), `stderr` (recebe progresso) e `interactive` (se stdin e
stdout são TTY). O `default` de uma option é metadado; o parser não o
aplica às options recebidas. Resolva o padrão em `run`, por exemplo o
`limit` recebido ou 10.

## Resultado

O resultado traz `data` (serializável, como `{ key, value }`), `text`
(função que monta o texto para pessoas, como uma tabela de pares) e `code`
(o exit code, `SUCCESS` quando não há falha).

## Códigos de saída por situação

| Situação | Atalho de erro do kit | Código |
| --- | --- | --- |
| argumento ou opção inválida depois do parse | usage | 2 |
| chave de configuração inexistente ou inválida | config | 3 |
| credencial ausente, cofre ilegível | credentials | 4 |
| HTTP fora de 2xx, timeout, DNS | network | 5 |
| arquivo ou registro inexistente | notFound | 6 |
| EACCES, EPERM | permission | 7 |
| TUI sem TTY | noTty | 8 |
| transporte MCP | mcp | 9 |
| cancelamento pelo usuário | interrupted | 130 |

Para erros de sistema de arquivos, o kit tem uma função que converte o
código de erro do sistema em família.

## Nomes

- Comandos, subcomandos e aliases em inglês (`list`, `get`, `set`, `remove`,
  `about`). Declare cada alias no registro antes de documentá-lo.
- Opções em inglês, inclusive as do domínio do produto (`--status`,
  `--json`, `--yes`, `--stdin`, `--reveal`).
- Chaves de `data` em camelCase inglês (`count`, `file`).
