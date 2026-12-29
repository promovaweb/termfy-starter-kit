# termfy-web no kit Go

Complementa o `SKILL.md` com os caminhos e comandos do
`termfy-starter-kit-go`. O servidor é Go puro, com `net/http`. O app no
navegador é o mesmo React do kit Bun, com Tailwind 4, Radix, motion e
lucide-react, e fica em `web/`. O resultado do build é versionado em
`internal/web/dist/` e embutido no binário: quem compila o projeto usa só o
Go. O Bun é necessário apenas para quem altera `web/`.

## Arquivos

| Papel | Arquivo |
| --- | --- |
| Rotas do app | `switch (path)` em `web/app/app.tsx` |
| Menu | `NAV` em `web/app/shell.tsx` |
| Páginas | `web/pages/`, uma por arquivo |
| Cabeçalho, carga, erro, copiar, estado | `Page`, `useLoad`, `ErrorBanner`, `CopyField` e `StateDot` em `web/components/app/page.tsx` |
| Avisos | `toast` em `web/components/app/toast.tsx` |
| Favicon e logo | `web/brand/` e `Logo` em `web/components/app/logo.tsx` |
| Componentes | `web/components/ui/` |
| Tokens de cor, texto e tempo | `web/styles/tokens.css` |
| Cliente da API | `api` e `ApiError` em `web/lib/api.ts` |
| Contratos da API | structs em `internal/server/api_types.go` e os mesmos tipos em `web/lib/api-types.ts` |
| Rotas da API | `dispatchAPI` em `internal/server/api.go` |
| Descrição OpenAPI | `fixed`, em `OpenAPIDocument`, de `internal/server/openapi.go` |
| Scope e sessão | `RequireScope` em `internal/server/principal.go` |

## Página com os dados de uma tool

`api.callTool` executa a tool pela API e devolve o conteúdo estruturado em
`data`. Uma falha prevista da tool chega com `isError: true` e status 200:
trate-a como erro.

```tsx
/** Orders: open orders read by the `orders_list` tool. */
import { Inbox } from "lucide-react";
import { ErrorBanner, Page, useLoad } from "../components/app/page";
import { Card } from "../components/ui/badge";
import { EmptyState, Skeleton } from "../components/ui/skeleton";
import { api } from "../lib/api";

interface OrdersData {
  orders: Array<{ id: string; customer: string }>;
}

async function loadOrders(): Promise<OrdersData> {
  const result = await api.callTool("orders_list", {});
  if (result.isError) throw new Error(result.text);
  return result.data as OrdersData;
}

/** Orders page. */
export function OrdersPage() {
  const { data, error, reload } = useLoad(loadOrders);
  return (
    <Page title="Orders" description="Open orders of the shop.">
      {error ? <ErrorBanner message={error} onRetry={reload} /> : null}
      {!data && !error ? <Skeleton className="h-64" /> : null}
      {data?.orders.length === 0 ? (
        <EmptyState icon={Inbox} title="No open orders" description="New orders show up here as soon as the shop receives them." />
      ) : null}
      {data?.orders.length ? (
        <Card className="px-5">
          <ul className="divide-y divide-border">
            {data.orders.map((order) => (
              <li key={order.id} className="flex items-center justify-between gap-4 py-3">
                <span className="min-w-0 truncate text-body">{order.customer}</span>
                <code className="font-mono text-code">{order.id}</code>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </Page>
  );
}
```

Registre com `case "/orders": return <OrdersPage />;` em `app.tsx` e
`{ href: "/orders", label: "Orders", icon: Inbox }` em `NAV`. O servidor já
entrega o app para qualquer rota de página. Os prefixos `/api/`, `/oauth/`,
`/mcp` e `/assets/` pertencem ao servidor.

Uma lista vazia precisa sair do Go como `[]`. Slice `nil` vira `null` no
JSON: inicie com `[]Order{}` na função de domínio.

`useLoad` guarda a função da primeira renderização. Quando a consulta
depende de um filtro que vai ao servidor, monte o trecho com `key={filtro}`
ou escreva o próprio efeito, descartando a resposta atrasada.

## Rota nova, quando a tool não atende

1. Declare a resposta em `internal/server/api_types.go`, com tags `json`, e
   repita o tipo em `web/lib/api-types.ts`.
2. Em `dispatchAPI`, acrescente o `case` com método e caminho. Chame
   `RequireScope(r, ctx, auth.ScopeRead)` antes de qualquer leitura:

   ```go
   case "GET /api/v1/orders/summary":
   	if _, err := RequireScope(r, ctx, auth.ScopeRead); err != nil {
   		return err
   	}
   	summary, err := orders.Summary(r.Context())
   	if err != nil {
   		return err
   	}
   	WriteJSON(w, http.StatusOK, summary)
   	return nil
   ```

3. Rota com corpo usa `decodeJSONObject` e `requireStringField`, que juntam
   os erros por campo em `[]ValidationIssue`. O servidor já limita o corpo a
   1 MiB.
4. Acrescente a rota a `fixed` em `openapi.go`, com o schema do corpo. Só
   assim ela aparece no `openapi.json` e no API console.
5. Acrescente o método em `api`, de `web/lib/api.ts`.

Erros previstos usam `&HTTPError{Status, Code, Message}`.

## Desenvolver e conferir

```bash
export MYCLI_HOME="$(mktemp -d)"
make web                                  # grava internal/web/dist/ com o Bun
go run . serve                            # abre o app com o build atual
go test ./internal/server/... ./internal/web/...
make web-check                            # acusa dist/ desatualizado, sem o Bun
make validate
```

Depois de cada mudança em `web/`, rode `make web` e versione
`internal/web/dist/` no mesmo commit. O `make validate` falha quando o build
ficou para trás das fontes.

O primeiro acesso pede o código de setup impresso no terminal. Use sempre
uma pasta temporária, para não alterar os usuários reais do binário.

Os testes HTTP montam o servidor com `server.NewContext` e
`server.NewHandler`, sobre `httptest` e `<BIN>_HOME` temporário. O roteiro
`web/tests/browser.mjs` percorre o painel com o Playwright em 360, 768 e
1440 px, nos dois temas. Acrescente ali a página nova.

## Compatibilidade

Starter kit Go a partir da v0.2.0. Projeto criado na v0.1.x não tem `web/`,
`internal/server/` nem `internal/auth/`: avise a pessoa em vez de montar um
servidor à parte.
