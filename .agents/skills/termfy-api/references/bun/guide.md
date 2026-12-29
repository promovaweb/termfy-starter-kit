# termfy-api no kit Bun

Complementa o `SKILL.md`, o `client-contract.md` e o `client-tests.md` com
os caminhos, as APIs e os comandos do `termfy-starter-kit-bun`. As seções
seguem a ordem da skill.

## Destinos

Crie sob `src/` a pasta nova `api` e o arquivo `<service>.ts` dentro dela.
Crie sob `tests/` o arquivo novo `api-<service>.test.ts`.

## Leia antes

- `src/config/credentials.ts`, `src/config/settings.ts`,
  `src/config/paths.ts`, `src/app/errors.ts` e `src/app/exit-codes.ts`.
- `tests/config.test.ts` para isolar configuração e cofre.
- [Testes com Bun.serve](testing-with-bun-serve.md).

## Regras

2. Centralize `fetch` no client.
3. Leia o token com `getCredential("<service>.token")`, substituindo o
   marcador por uma string literal, como `getCredential("shop.token")`.
   Preserve `AppError` de configuração e credenciais.
4. Declare `<service>.baseUrl` em `SETTINGS_SCHEMA`. Use `readSettings` e
   `getPath` para ler a URL.
5. Use `AbortSignal.timeout(timeoutMs)` novo em cada tentativa.
6. Converta falhas em `error.network(message, details)`, com
   `ExitCode.NETWORK_OR_API`.
8. Use `Bun.serve` em loopback nos testes.

## Contrato do client

Entrada do schema em `src/config/settings.ts`:

```ts
const serviceSetting = {
  key: "shop.baseUrl",
  type: "string" as const,
  default: "https://api.example.com",
  description: "Base URL for the shop API.",
};
```

Acrescente a entrada a `SETTINGS_SCHEMA`. Leia-a com
`getPath(readSettings(), "shop.baseUrl")` e o token com
`getCredential("shop.token")`. Na conferência manual, cada
`getCredential("<nome>")` de `src/` precisa aparecer em Credentials do
`CLISPEC.md` quando a spec fecha.

Tipos locais a criar:

```ts
export interface Order {
  id: string;
  status: string;
}

export interface ListOrdersInput {
  limit: number;
  status?: string;
  cursor?: string;
}

export interface OrdersPage {
  items: Order[];
  nextCursor: string | null;
}
```

Valide respostas como `unknown` antes de convertê-las nesses tipos. Não
use uma coerção TypeScript como substituto da validação. Trate 204 sem
chamar `response.json()`.

Monte query com `URL` e `URLSearchParams`. Codifique identificadores no
path com `encodeURIComponent`. Em cada tentativa, use `AbortSignal.timeout`
com o menor valor entre o limite por tentativa e o tempo restante.

Na tabela de erros, o erro de credenciais é `error.credentials`, o de
configuração é `error.config` e o de rede é `error.network`. Não capture
`AppError` de configuração, cofre ou validação de entrada no mesmo ramo de
retry de rede.

O contrato do starter kit aceita dados adicionais no segundo argumento:

```ts
throw error.network("Shop API request failed.", {
  service: "shop",
  method: "GET",
  status: 503,
  body: "Service temporarily unavailable",
  attempts: 3,
});
```

Importe `error` de `src/app/errors.ts` com caminho relativo ao módulo.
`error.network` cria `AppError` com `ExitCode.NETWORK_OR_API`. Use
`status: null` e `body: null` se nenhuma resposta chegou. Nunca repasse
`cause`. Com 429 acima do orçamento, devolva `error.network` com status 429.

## Passos

2. Crie a pasta `api` sob `src/` e o módulo `<service>.ts`.
3. Acrescente a key de URL em `src/config/settings.ts`.
4. Crie erros de transporte usando `src/app/errors.ts`.
5. Crie `api-<service>.test.ts` sob `tests/`, seguindo
   [testing-with-bun-serve.md](testing-with-bun-serve.md).
6. Nos commands, declare `ExitCode.CREDENTIALS`, `ExitCode.CONFIG` e
   `ExitCode.NETWORK_OR_API` quando aplicáveis.
7. Rode `bun test` e `bun run typecheck`. Se a CLI mudar, rode
   `bun run opencli` antes de `bun run validate`.

## Compatibilidade

Starter kit a partir da v0.9.0 (specs em Markdown puro, sem command
`spec`). Referências existentes em `src/config/settings.ts`,
`src/config/credentials.ts`, `src/config/paths.ts`, `src/app/errors.ts`,
`src/app/exit-codes.ts`, `tests/config.test.ts`, `docs/configuration.md`
e `docs/cli.md`. A pasta `api` sob `src/` e o teste por
serviço sob `tests/` são criados pela aplicação desta skill.
