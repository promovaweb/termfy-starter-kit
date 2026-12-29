# Configuração e credenciais

Todo arquivo de configuração próprio do binário usa TOML e tem a extensão
`.toml`. As preferências ficam em `settings.toml`; consulte o caminho em uso
com `{{bin}} config path`.

Quem vem de uma versão anterior tem um `settings.json` legado. Na primeira
leitura o binário migra o arquivo: todos os valores passam para
`settings.toml` e o JSON vira `settings.json.bak`. Nada se perde e não há
passo manual.

O binário guarda os arquivos abaixo em `~/.{{bin}}/`.

| Arquivo | Conteúdo | Permissão |
| --- | --- | --- |
| `settings.toml` | preferências em texto claro | 0600 |
| `credentials.json` | envelope AES-256-GCM com os segredos | 0600 |
| `master.key` | master key em hexadecimal, criada na primeira gravação | 0600 |

A pasta é criada com 0700. A variável `{{BIN}}_HOME` troca a raiz, útil em
testes e CI.

## settings.toml

Keys em notação de ponto. O schema do esqueleto:

| Key | Tipo | Padrão | Função |
| --- | --- | --- | --- |
| `output.format` | `text` ou `json` | `text` | formato padrão da saída do CLI |
| `output.colors` | boolean | `true` | cores ANSI na saída de texto |
| `tui.icons` | `auto`, `nerd`, `unicode` ou `ascii` | `auto` | conjunto de ícones da TUI; `auto` usa `nerd` no Ghostty, no Kitty, no WezTerm e no Omarchy, `ascii` no console Linux e `unicode` nos demais terminais |
| `tui.initialTab` | `overview`, `settings`, `credentials`, `docs`, `about`, `server` ou `access` | `overview` | aba aberta ao iniciar a TUI |
| `tui.motion` | boolean | `true` | animações curtas de diálogos e toasts; `false` deixa a interface estática |
| `tui.mouse` | boolean | `true` | mouse na TUI: clique, hover e roda. `false` devolve a seleção de texto ao terminal |
| `tui.theme` | `terminal` | `terminal` | paleta da TUI |
| `telemetry.enabled` | boolean | `false` | reservado para projetos derivados |
| `server.host` | texto | `127.0.0.1` | endereço de escuta do modo web; `0.0.0.0` aceita a rede ou a tailnet |
| `server.port` | número | derivada do nome (40000 a 49999) | porta do modo web |
| `server.public_url` | URL | vazio | URL pública (`http://` ou `https://`, com host, sem usuário/senha, query ou fragmento; barra final removida) usada no OAuth e nas instruções de conexão. Vale sem reiniciar o servidor, salvo quando `serve` sobe com `--public-url`. Vazio usa `http://<host>:<port>`. |
| `server.allowed_origins` | lista separada por vírgula | vazio | origens extras aceitas pelo CORS; a URL pública sempre entra |
| `server.trust_proxy` | boolean | `false` | usa o IP informado em `X-Forwarded-For` por um proxy ou túnel local nos limites de tentativas |

No arquivo, as keys viram tabelas TOML:

```toml
[output]
format = "json"

[server]
port = 4321
public_url = "https://tools.exemplo.com"
```

Commands:

```bash
{{bin}} config list
{{bin}} config get tui.theme
{{bin}} config set output.format json
{{bin}} config unset telemetry.enabled
{{bin}} config path
{{bin}} config schema
```

Keys fora do schema são aceitas como texto. Para que uma key nova ganhe tipo,
padrão e documentação, acrescente-a a `SETTINGS_SCHEMA` em
`src/config/settings.ts`.

## credentials.json

O arquivo guarda um envelope:

```json
{ "version": 1, "algorithm": "aes-256-gcm", "iv": "<base64>", "tag": "<base64>", "data": "<base64>" }
```

`data` é o JSON `{ "name": "value" }` cifrado. Names seguem
`[a-z0-9][a-z0-9_.-]{0,63}`, por exemplo `openai.api_key` ou `github.token`.

A master key tem 32 bytes e vem, nesta ordem:

1. da variável `{{BIN}}_MASTER_KEY` (64 caracteres hexadecimais);
2. do arquivo `master.key`, gerado automaticamente.

Gere uma chave para a variável com `openssl rand -hex 32`. Quando a variável
está definida, `master.key` é ignorado.

Commands:

```bash
{{bin}} credentials set openai.api_key            # digita sem eco
printf '%s' "$TOKEN" | {{bin}} credentials set github.token --stdin
{{bin}} credentials get openai.api_key            # mascarado
{{bin}} credentials get openai.api_key --reveal   # em claro
{{bin}} credentials list
{{bin}} credentials remove github.token
{{bin}} credentials status
{{bin}} credentials clear --yes
```

## O que a cifra protege

A cifra protege o arquivo contra leitura casual, cópia em backup e varredura
do disco por outras ferramentas. Um processo que roda com o mesmo usuário do
sistema consegue ler `master.key` e decifrar o conteúdo. Para um nível acima, injete a
chave por `{{BIN}}_MASTER_KEY` a partir de um gerenciador de segredos e não
grave `master.key` em disco.

## Usar uma credencial no código

```ts
import { getCredential } from "../config/credentials.ts";

const token = getCredential("github.token"); // lança AppError(4) quando não existe
```

O valor fica fora de log, de mensagem de erro, de `data` do `--json` e de
resposta de tool MCP.

## Variáveis de ambiente

| Variável | Efeito |
| --- | --- |
| `{{BIN}}_HOME` | troca `~/.{{bin}}/` por outra pasta |
| `{{BIN}}_MASTER_KEY` | master key em hex; dispensa `master.key` |
| `NO_COLOR` | desliga cores na saída de texto |

## Rotação da master key

| Command ou option | Efeito |
| --- | --- |
| `credentials rotate-key` | Gera chave aleatória, recifra o cofre e grava `master.key` com 0600. |
| `credentials rotate-key --from-env` | Lê a chave atual de `master.key` e usa `{{BIN}}_MASTER_KEY` como chave nova. |

`{{bin}} credentials rotate-key` abre o cofre com a chave atual e preserva
seus valores ao recifrar. A opção `--from-env` exige a chave atual em disco
e uma chave nova de 64 caracteres hexadecimais na variável. A chave nova
também é gravada em `master.key` com 0600. Sem cofre ou chave atual, o command
retorna exit code 4 (`CREDENTIALS`). Em JSON, retorna `{ rotated, source }`,
sem o conteúdo das chaves.

Sem `--from-env`, se a chave anterior veio da variável, remova essa variável
do shell após a rotação: `unset {{BIN}}_MASTER_KEY`. Ela tem prioridade sobre
o arquivo nas próximas execuções. Não execute gravações no cofre durante a
rotação. Os dois arquivos são preparados antes da substituição; falhas de
gravação comuns restauram a chave anterior por substituição atômica. Se essa
restauração também falhar, os arquivos de recuperação ficam na pasta
`.rotate-*` indicada pelo erro; a cópia `previous.key` mantém permissão 0600. Como são dois arquivos, uma
interrupção do processo entre as substituições exige recuperação de backup.
