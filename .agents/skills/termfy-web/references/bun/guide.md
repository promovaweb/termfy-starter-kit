# termfy-web no kit Bun

Complementa o `SKILL.md` com os caminhos e comandos do
`termfy-starter-kit-bun`. O app usa React, Tailwind 4, Radix, motion e
lucide-react, já instalados.

## Arquivos

| Papel | Arquivo |
| --- | --- |
| Rotas do app | `switch (path)` em `src/web/app/app.tsx` |
| Menu | `NAV` em `src/web/app/shell.tsx` |
| Páginas | `src/web/pages/`, uma por arquivo |
| Cabeçalho, carga, erro, copiar, estado | `Page`, `useLoad`, `ErrorBanner`, `CopyField` e `StateDot` em `src/web/components/app/page.tsx` |
| Avisos | `toast` em `src/web/components/app/toast.tsx` |
| Favicon e logo | `src/web/brand/` e `Logo` em `src/web/components/app/logo.tsx` |
| Componentes | `src/web/components/ui/` (`button`, `dialog`, `input`, `select`, `skeleton` com `EmptyState`, `switch`, `table`, `tabs`, `tooltip`, `badge` com `Card`) |
| Tokens de cor, texto e tempo | `src/web/styles/tokens.css` |
| Cliente da API | `api` e `ApiError` em `src/web/lib/api.ts` |
| Contratos da API | `src/server/api-types.ts` |
| Rotas da API | `handleApi` em `src/server/api.ts` |
| Descrição OpenAPI | `FIXED` em `src/server/openapi.ts` |
| Scope e sessão | `requireScope` em `src/server/principal.ts` |

## Página com os dados de uma tool

`api.callTool` executa a tool pela API e devolve `structuredContent` em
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

`useLoad` guarda a função da primeira renderização. Quando a consulta
depende de um filtro que vai ao servidor, monte o trecho com `key={filtro}`
ou escreva o próprio efeito, descartando a resposta atrasada.

## Rota nova, quando a tool não atende

1. Declare a resposta em `src/server/api-types.ts` e na tabela de rotas do
   fim do arquivo.
2. Em `handleApi`, chame `requireScope` antes de qualquer leitura e use
   `readJson(request, Schema)` com um schema Zod de `src/server/bodies.ts`.
3. Acrescente a rota a `FIXED` em `openapi.ts`, com `body: bodySchema(Schema)`
   quando ela recebe corpo. Só assim ela aparece no `openapi.json` e no API
   console, onde você pode experimentá-la.
4. Acrescente o método em `api`, com o tipo importado de `api-types`.

Erros previstos usam `HttpError(status, code, mensagem)`.

## Desenvolver e conferir

```bash
MYCLI_HOME="$(mktemp -d)" bun run web:dev   # recarrega ao salvar
bun test tests/server.test.ts tests/server-web.test.ts
bun run build                               # embute o app no binário
bun run validate
```

O primeiro acesso pede o código de setup impresso no terminal. Use sempre
uma pasta temporária, para não alterar os usuários reais do binário.

Os testes HTTP sobem o servidor com
`startServer({ host: "127.0.0.1", port: 0, web: null, log: false })` e
`<BIN>_HOME` temporário. O kit não traz testes de navegador: confira as
larguras, os temas e o teclado com o navegador que o agente tiver.

## Compatibilidade

Starter kit a partir da v1.2.0 (API console, `src/server/bodies.ts` e
`src/web/brand/`), com `src/web/`, `src/server/` e
`src/auth/`. A TUI e a web não compartilham componentes: compartilham as
funções de domínio e os mesmos campos na mesma ordem.
