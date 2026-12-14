# Modo web

`{{bin}} serve` sobe o quarto modo do binário: um servidor HTTP que entrega,
no mesmo processo e na mesma porta,

- o app web embutido, para quem prefere o navegador ao terminal;
- a API HTTP em `/api/v1`, com descrição OpenAPI;
- o servidor MCP por Streamable HTTP em `/mcp`;
- o servidor OAuth 2.1 que deixa o ChatGPT, o claude.ai e outros clientes
  MCP se conectarem com login e consentimento.

Nada disso exige banco de dados. Usuários, tokens de API, clientes OAuth e
concessões ficam no mesmo cofre cifrado das credenciais
(`~/.{{bin}}/credentials.json`), em entradas reservadas que começam por
`@auth/` e que `credentials list` não mostra.

## Subir o servidor

```bash
{{bin}} serve                      # 127.0.0.1 na porta padrão
{{bin}} serve --port 4321 --open   # outra porta, abrindo o navegador
{{bin}} serve --host 0.0.0.0 --public-url https://tools.exemplo.com
```

A porta padrão sai do nome do binário (um hash na faixa 40000 a 49999), para
que dois binários derivados não disputem a mesma porta. As options valem
para a execução; os valores fixos ficam nas keys `server.*` de
`settings.toml` (veja a configuração).

| Option | Efeito |
| --- | --- |
| `--host <address>` | Endereço de escuta. `0.0.0.0` aceita outras máquinas. |
| `--port <number>` | Porta TCP. `0` escolhe uma porta livre. |
| `--public-url <url>` | URL pública usada no OAuth, nos links e no bloco Conectar. |
| `--open` | Abre o app no navegador padrão. |

O servidor escreve o endereço, o log de acesso (método, caminho, status e
tempo, nunca query string, cookie ou token) e os avisos em stderr. Ctrl+C
encerra. Porta ocupada ou endereço inválido saem com exit code `SERVER`.

## Primeiro acesso

Enquanto não existe usuário, `serve` imprime em stderr um código de setup de
dez caracteres, válido uma vez e só naquele processo. Abra `/setup` no
navegador, digite o código e crie o primeiro usuário. O código prova que
quem cria o usuário tem acesso ao terminal da máquina.

Pelo terminal, sem o navegador:

```bash
{{bin}} server user set admin     # a senha é digitada sem eco
printf '%s' "$SENHA" | {{bin}} server user set admin --stdin
```

A senha nunca passa por argumento. Ela é guardada com argon2id e precisa de
dez caracteres ou mais. A sessão do navegador dura 12 horas, num cookie
`HttpOnly` assinado; trocar a senha encerra as sessões abertas.

## Conectar o ChatGPT e o claude.ai

Esses clientes chegam ao servidor pela internet e exigem HTTPS. O caminho:

1. Ponha o servidor atrás de um túnel ou de um proxy com HTTPS (Tailscale
   Funnel, Cloudflare Tunnel, Caddy, Traefik).
2. Grave a URL pública: `{{bin}} config set server.public_url https://…`.
   Atrás de proxy, ligue também `server.trust_proxy` para o log e o
   limitador usarem o IP real.
3. No cliente, adicione um conector MCP personalizado com a URL
   `https://…/mcp`. Não há chave para colar.
4. O cliente descobre o servidor OAuth sozinho, abre o navegador nesta
   instância, você faz login e escolhe as permissões.

Depois disso o app aparece em **Connected apps** e em
`{{bin}} server oauth list`, de onde pode ser desconectado.

### Como o OAuth funciona

| Peça | Padrão |
| --- | --- |
| Descoberta | `/.well-known/oauth-protected-resource/mcp` (RFC 9728) e `/.well-known/oauth-authorization-server` (RFC 8414, com o alias OpenID) |
| Registro do cliente | registro dinâmico em `/oauth/register` (RFC 7591) ou documento de metadados do cliente (`client_id` em HTTPS) |
| Autorização | `/oauth/authorize` com PKCE S256 obrigatório e `resource` igual à URL de `/mcp` (RFC 8707) |
| Tokens | `/oauth/token`: access token de 1 hora e refresh token rotativo de 30 dias |
| Revogação | `/oauth/revoke` |

Todo cliente é público: a segurança vem do PKCE, da URI de retorno conferida
por igualdade e do consentimento. O código de autorização vale 60 segundos e
uma vez. Um refresh token já usado que volte a aparecer revoga a conexão
inteira. O OAuth concede `read` e `write`, nunca `admin`.

## Escopos

| Escopo | Permite |
| --- | --- |
| `read` | listar tools e chamar as que só leem (`readOnlyHint`), ler a visão geral, as settings e a documentação |
| `write` | chamar tools que criam, alteram ou apagam |
| `admin` | gerenciar settings, credenciais, tokens e clientes OAuth pela API |

A sessão do navegador tem os três. Uma tool sem `readOnlyHint: true` exige
`write`; ao escrever uma tool que só consulta, declare
`annotations: { readOnlyHint: true }` para que tokens de leitura a alcancem.

## Tokens de API

Para agentes, scripts e automações que chamam `/mcp` ou `/api/v1`:

```bash
{{bin}} server token create n8n                      # read e write
{{bin}} server token create ci --scope read --expires 90
{{bin}} server token list
{{bin}} server token revoke tok_0123456789
```

O valor (`{{bin}}_` seguido de 32 caracteres) aparece uma vez, na criação; o
cofre guarda só o SHA-256. Envie como `Authorization: Bearer <token>`.

Num cliente MCP por HTTP:

```bash
claude mcp add --transport http {{bin}} https://…/mcp --header "Authorization: Bearer <token>"
```

Na própria máquina, o servidor stdio (`{{bin}} mcp`) continua sendo o
caminho mais simples e não precisa de token.

## MCP por HTTP

`/mcp` responde ao transporte Streamable HTTP sem sessão: cada `POST` monta
um servidor com as mesmas tools, resources e prompts do modo stdio e
responde em JSON. `GET` e `DELETE` respondem 405. Sem token, a resposta é
401 com `WWW-Authenticate` apontando para os metadados do recurso, que é o
que leva os clientes ao OAuth.

## API HTTP

| Rota | Escopo | Função |
| --- | --- | --- |
| `GET /api/v1/session` | público | sessão atual e se falta o primeiro usuário |
| `POST /api/v1/session` | público | login (grava o cookie) |
| `DELETE /api/v1/session` | sessão | logout |
| `POST /api/v1/setup` | público, sem usuários | cria o primeiro usuário com o código de setup |
| `GET /api/v1/about` | público | identidade do binário |
| `GET /api/v1/openapi.json` | público | descrição OpenAPI 3.1 |
| `GET /api/v1/overview` | `read` | URLs, autenticação, doctor e contagens |
| `GET /api/v1/doctor` | `read` | diagnóstico |
| `GET /api/v1/docs` | `read` | documentação embutida em Markdown |
| `GET /api/v1/tools` | `read` | tools com o JSON Schema de entrada |
| `POST /api/v1/tools/<name>` | `read` ou `write` | chama a tool; o corpo é o objeto de argumentos |
| `GET /api/v1/config` | `read` | keys de settings com valores em vigor |
| `PUT /api/v1/config` | `admin` | grava uma key (`{ key, value }`) |
| `GET`, `PUT /api/v1/credentials` | `admin` | nomes com valores mascarados; grava uma credencial |
| `DELETE /api/v1/credentials/<name>` | `admin` | remove uma credencial |
| `GET`, `POST /api/v1/tokens` | `admin` | lista e cria tokens |
| `DELETE /api/v1/tokens/<id>` | `admin` | revoga um token |
| `GET /api/v1/oauth/clients` | `admin` | clientes OAuth |
| `DELETE /api/v1/oauth/clients/<id>` | `admin` | desconecta um cliente |

Cada tool registrada vira `POST /api/v1/tools/<name>` sem código extra: a
API chama a tool pelo mesmo servidor MCP, com a mesma validação. Erros
respondem `{ "error": { "code", "message", "issues"? } }`. Tokens OAuth valem
só em `/mcp`; a API aceita a sessão do navegador ou um token de API.

## O app web

O app tem setup, login, **Overview** (contagens, bloco Conectar e saúde),
**Tools** (filtro e execução com formulário gerado do schema), **API
tokens**, **Connected apps**, **Settings**, **Credentials**, **Docs** e a
tela de consentimento do OAuth. Tema claro, escuro ou do sistema; movimento
reduzido quando o sistema pede.

O código fica em `src/web/` (React, Tailwind 4, Radix e motion). Em
desenvolvimento, `bun run web:dev` serve as fontes com recarga. `bun run
build` roda `bun run web:build` antes de compilar, e o build entra no
executável: o binário final não lê arquivos do disco para servir o app.

## Segurança

- Cabeçalhos em toda resposta: CSP só com a origem do servidor,
  `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`,
  `X-Content-Type-Options: nosniff`.
- Escritas com cookie exigem `Origin` igual à URL pública ou ao endereço
  usado pelo navegador (proteção contra CSRF).
- CORS só para a URL pública e para `server.allowed_origins`; os endpoints
  de descoberta e de token do OAuth respondem a qualquer origem, como pedem
  os clientes MCP.
- Limitadores de tentativa no login, no setup, no registro OAuth e no
  endpoint de token.
- Nenhuma resposta, log ou frame da TUI mostra senha, token ou valor de
  credencial, salvo o token de API na resposta que o cria.

## Administração

```bash
{{bin}} server status              # endereço, se está no ar e contagens
{{bin}} server user list
{{bin}} server user remove alice
{{bin}} server oauth list
{{bin}} server oauth revoke client_abc123
{{bin}} server reset-auth --yes    # apaga usuários, tokens e conexões OAuth
```

Esses commands leem e gravam o cofre e funcionam com o servidor parado. A
aba **Server** da TUI mostra o mesmo e cria tokens, que vão para a área de
transferência sem aparecer na tela. A tool MCP `server_status` devolve o
estado sem segredos.
