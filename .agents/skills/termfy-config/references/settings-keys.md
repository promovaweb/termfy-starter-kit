# Declarar uma chave de configuração

Cada chave é uma definição no schema de settings do kit, com estes campos:

| Campo | Exemplo `api.timeoutMs` | Exemplo `output.language` |
| --- | --- | --- |
| `key` | `api.timeoutMs` | `output.language` |
| `type` | `number` | `enum` |
| `default` | `10000` | `pt-BR` |
| `values` | (não se aplica) | `pt-BR`, `en` |
| `description` | `Maximum API response wait time in milliseconds.` | `Language of text messages.` |

Acrescente as definições ao schema de settings. `api.timeoutMs` e
`output.language` são extensões do exemplo; implemente o consumo dessas
chaves no projeto. O código da declaração e da leitura em cada linguagem
está em `references/<stack>/guide.md`.

## Tipos

| Tipo | Conversão em `config set` | Validação |
| --- | --- | --- |
| `string` | texto como veio | nenhuma |
| `number` | conversão numérica do texto | precisa ser finito |
| `boolean` | `true/false`, `yes/no`, `1/0`, `on/off` | fora disso falha com 3 |
| `enum` | texto como veio | precisa estar em `values` |

## Nomes

`group.key` em camelCase: `output.format`, `tui.initialTab`,
`api.timeoutMs`. Grupos existentes: `output`, `tui`, `telemetry`. Crie um
grupo novo quando o domínio for outro (`api`, `sync`, `editor`).

## Leitura no código

Leia o valor pelo caminho `group.key` sobre as settings já mescladas com os
padrões. Se a chave não estiver no arquivo, vale o padrão do esquema. A
leitura não valida todos os valores já gravados: um objeto pai substituído
por um escalar pode ocultar a chave; trate valores ausentes ou inválidos no
consumidor.

## Documentação

Acrescente a linha na tabela de `docs/configuration.md`. O comando
`config schema` lê o esquema e já exibe a chave.
