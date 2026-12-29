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
quem cria o usuário tem acesso ao terminal da máquina. Depois de criar o
usuário, a tela oferece confirmar o endereço público (já preenchido com o
endereço do navegador) ou pular para configurar depois.

Pelo terminal, sem o navegador:

```bash
{{bin}} server user set admin               # a senha é digitada sem eco
{{bin}} server user set admin --generate    # gera uma senha forte e imprime uma vez
printf '%s' "$SENHA" | {{bin}} server user set admin --stdin
```

A senha nunca passa por argumento. Ela é guardada com argon2id e precisa de
dez caracteres ou mais. A sessão do navegador dura 12 horas, num cookie
`HttpOnly` assinado; trocar a senha encerra as sessões abertas. Remover
o usuário encerra também as conexões OAuth que ele autorizou.

## Conectar o ChatGPT e o claude.ai

Esses clientes chegam ao servidor pela internet e exigem HTTPS. Prefira expor
na porta 443, porque o ChatGPT e outros clientes podem recusar portas
alternativas.

### Passo a passo com Tailscale Funnel

1. Confira a porta local configurada (ou escolha uma com `server.port`).
2. Publique o servidor na porta 443 com Tailscale Funnel:

```bash
tailscale funnel --bg --https=443 http://127.0.0.1:<porta>
```

3. Grave a URL pública gerada pelo Funnel e ligue o cabeçalho de proxy:

```bash
{{bin}} config set server.public_url https://<sua-maquina>.ts.net
{{bin}} config set server.trust_proxy true
```

4. Suba o servidor com `{{bin}} serve` e rode o diagnóstico de conexão:

```bash
{{bin}} server connect
```

5. Com tudo verde, adicione no ChatGPT ou no claude.ai um conector MCP
   personalizado com a URL `https://<sua-maquina>.ts.net/mcp`. Não há chave
   para colar: o cliente descobre o servidor OAuth sozinho, abre o navegador
   nesta instância, você faz login e escolhe as permissões.

Com Cloudflare Tunnel, Caddy ou Traefik, o fluxo é o mesmo: publique em HTTPS
na porta 443, configure `server.public_url` e `server.trust_proxy`, rode
`{{bin}} server connect` e cadastre `https://…/mcp` no cliente.

Com `server.trust_proxy` ligado, os limites de tentativas usam o último IP de
`X-Forwarded-For`, que é o escrito pelo proxy, e só quando a conexão vem desta
máquina ou de uma rede privada, como a do Docker. Os demais itens da lista são
ignorados, porque quem faz o pedido pode inventá-los.

Depois disso o app aparece em **Connected apps** e em
`{{bin}} server oauth list`, de onde pode ser desconectado.

### Diagnóstico de 401 no log do servidor

Quando `/mcp` ou `/api/v1` recusa um token, ou recebe uma chamada sem token e
sem sessão, a linha de acesso do 401 em stderr traz `auth=<motivo>`. Senha
errada no login também responde 401, sem motivo no log. A linha sai sem nunca registrar o token, o prefixo, o cookie ou a query
string. A resposta HTTP não muda.

| Motivo no log | Causa | Como resolver |
| --- | --- | --- |
| `missing` | Requisição sem header `Authorization` (ou sem cookie de sessão em `/api/v1`). | Envie `Authorization: Bearer <token>`, faça login no navegador ou conclua o fluxo OAuth. |
| `malformed` | Header `Authorization` não segue o formato `Bearer <token>`. | Corrija o header para `Authorization: Bearer <token>`, sem esquema `Basic` ou espaços extras. |
| `unknown` | Token inexistente, revogado ou rotacionado. | Crie ou rotacione o token e atualize o cliente com o valor novo. |
| `expired` | Token de API ou access token OAuth venceu. | Rotacione o token de API. O ChatGPT e o claude.ai renovam o access token sozinhos; se o motivo se repetir, reconecte o cliente. |
| `wrong_resource` | Access token OAuth emitido para outra URL de `/mcp`, vencido ou não. | Confirme `server.public_url`, rode `{{bin}} server connect` e reconecte o cliente. |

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
{{bin}} server token rotate tok_0123456789           # valor novo na mesma gravação
{{bin}} server token revoke tok_0123456789
```

O valor (`{{bin}}_` seguido de 32 caracteres) aparece uma vez, na criação ou
na rotação; o cofre guarda só o SHA-256. A rotação troca o id e invalida o
valor antigo na mesma gravação do cofre, mantendo nome, scopes e a regra de
validade (ou aplicando `--expires <days>`). Envie como
`Authorization: Bearer <token>`.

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

O app tem setup, login, **Overview** (contagens, bloco Conectar com link
direto para **Public address** quando falta HTTPS e saúde),
**Tools** (filtro e execução com formulário gerado do schema), **API
console**, **API tokens**, **Connected apps**, **Settings**, **Credentials**, **Docs** e a
tela de consentimento do OAuth. Tema claro, escuro ou do sistema; movimento
reduzido quando o sistema pede. O rodapé do menu lateral e do menu no celular
exibe os links configurados em `termfy.links` e a versão do binário.

Em **Settings**, o cartão **Public address** mostra o endereço público em uso,
permite preencher com o endereço aberto no navegador (**Use this address**) e
aplica a troca sem reiniciar o servidor. O cartão avisa quando o endereço não
usa HTTPS ou difere do endereço do navegador, e pede confirmação quando há
apps conectados por OAuth (porque tokens antigos deixam de valer para a URL
nova). Quando `serve` sobe com `--public-url`, a flag tem prioridade e o
cartão fica somente leitura.

O código fica em `src/web/` (React, Tailwind 4, Radix e motion). O
favicon e o logo do menu e do login são os arquivos de `src/web/brand/`:
troque-os pelos da sua marca, com os mesmos nomes. Em
desenvolvimento, `bun run web:dev` serve as fontes com recarga. `bun run
build` roda `bun run web:build` antes de compilar, e o build entra no
executável: o binário final não lê arquivos do disco para servir o app.

### Testar a API pelo navegador

O **API console** (`/console`) lê o `openapi.json` do servidor, então toda
rota descrita ali e toda tool nova aparecem na lista sem código extra.

1. Escolha a operação. O método, o caminho e um corpo de exemplo vêm prontos.
2. Preencha os parâmetros e edite o corpo.
3. Em **Sign as**, use a sua sessão, cole um token de API para conferir as
   permissões dele, ou envie sem identificação.
4. Envie com o botão ou com Ctrl+Enter e leia status, tempo, cabeçalhos e
   corpo.

As chamadas são reais e alteram dados reais; `DELETE` pede confirmação. O
token colado e a lista de recentes ficam só na memória da página. **Copy as
curl** gera o comando equivalente, que lê o token da variável `API_TOKEN`.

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
{{bin}} server connect             # confere HTTPS, porta 443, /healthz, OAuth e /mcp
{{bin}} server user list
{{bin}} server user remove alice
{{bin}} server token rotate tok_0123456789
{{bin}} server oauth list
{{bin}} server oauth revoke client_abc123
{{bin}} server reset-auth --yes    # apaga usuários, tokens e conexões OAuth
```

Esses commands leem e gravam o cofre e funcionam com o servidor parado. A
aba **Access** da TUI faz o mesmo sem sair do terminal: cria usuários com
senha gerada ou digitada, troca senhas, cria, rotaciona e revoga tokens e
desconecta clientes OAuth. Senha gerada e token novo aparecem uma única vez,
escondidos até `v`, com `c` para copiar. A aba **Server** mostra endereço,
estado, contagens, como conectar e a tecla `u` para editar a URL pública com
a mesma validação do CLI e da API. A tool MCP `server_status` devolve o
estado sem segredos.
