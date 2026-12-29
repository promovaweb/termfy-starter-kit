# termfy-database no kit Bun

Complementa o `SKILL.md`, o `migrations.md` e o `repositories.md` com os
caminhos, as APIs e os comandos do `termfy-starter-kit-bun`. As seções
seguem a ordem da skill.

## Leia antes

- Os stubs `template/db/database.ts`, `template/db/migrations/index.ts`,
  `template/db/migrations/0001-create-notes.ts`,
  `template/db/repository.ts`, `template/db/command.ts` e
  `template/db/example-test.ts`.
- `src/config/paths.ts`, para a pasta de dados do app.

## Regras

1. A pasta do banco é `db` em `src/`.
2. O caminho vem de `databasePath()`.
3. Migrations em `db/migrations/NNNN-<name>.ts`, dentro de `src/`,
   registradas em `db/migrations/index.ts`.
5. A abertura é `openDatabase()`.
6. Use `bun:sqlite`; não acrescente driver ou ORM ao `package.json`.
7. Repositórios em `db/<resource>.ts` dentro de `src/`.
8. Segredos ficam no cofre (`getCredential()`).
9. Erros do SQLite viram `AppError`.
10. Testes usam `openDatabase(":memory:")`.
12. O backup é feito por `migrate()`.

## Passos

2. Copie `template/db/database.ts` para `db/database.ts` e
   `template/db/migrations/index.ts` para `db/migrations/index.ts`, ambos
   dentro de `src/`, ajustando os imports (`../../src/` vira `../`).
3. O `index.ts` copiado importa a migration de exemplo de notes.
4. Crie a migration em `db/migrations/NNNN-<name>.ts`, sob `src/`, e
   registre-a no `index.ts`.
5. Crie o repositório em `db/<resource>.ts`, sob `src/`, a partir de
   `template/db/repository.ts`.
6. Copie `template/db/command.ts` para `db.ts` em `src/cli/commands/` e
   registre em `src/cli/commands.ts`.
7. Abra o banco no `run` e feche em `finally`.
8. Escreva os testes a partir de `template/db/example-test.ts` em
   `tests/<resource>.test.ts`.
10. Rode `bun run build` e o binário de `dist/` numa pasta vazia com
    `<BIN>_HOME` temporário.
12. Rode `bun run validate`.

## Migrations

```text
src/
  db/
    database.ts              openDatabase(), migrate(), migrationStatus()
    migrations/
      index.ts               registro em ordem; checkMigrations()
      0001-create-orders.ts
      0002-add-orders-status.ts
    orders.ts                repositório da tabela orders
```

Ao abrir, `openDatabase()` aplica as migrations pendentes.

```ts
import type { Migration } from "./index.ts";

export const createOrders: Migration = {
  version: 1,
  name: "create_orders",
  up: `
    CREATE TABLE orders (
      id INTEGER PRIMARY KEY,
      external_id TEXT NOT NULL UNIQUE,
      total_cents INTEGER NOT NULL,
      created_at TEXT NOT NULL
    ) STRICT;
    CREATE INDEX orders_created_at ON orders (created_at);
  `,
};
```

E no registro:

```ts
import { createOrders } from "./0001-create-orders.ts";
import { addOrdersStatus } from "./0002-add-orders-status.ts";

export const migrations: readonly Migration[] = checkMigrations([createOrders, addOrdersStatus]);
```

`checkMigrations()` recusa versão fora de sequência e SQL vazio. O arquivo
de exemplo é `0002-add-orders-status.ts`, com `name: "add_orders_status"`.
O import estático fica no `index.ts`. O backup com `VACUUM INTO` e a recusa
de banco mais novo são feitos por `migrate()`; o teste roda `migrate()` de
novo para conferir que nada muda.

## Repositórios

```ts
import type { Database } from "bun:sqlite";

export interface Order { id: number; externalId: string; totalCents: number; createdAt: string }
interface OrderRow { id: number; external_id: string; total_cents: number; created_at: string }

const toOrder = (row: OrderRow): Order => ({
  id: row.id, externalId: row.external_id, totalCents: row.total_cents, createdAt: row.created_at,
});

export function listOrders(db: Database, limit = 50): Order[] {
  return db.query<OrderRow, { limit: number }>(
    "SELECT id, external_id, total_cents, created_at FROM orders ORDER BY created_at DESC LIMIT $limit",
  ).all({ limit }).map(toOrder);
}
```

A função recebe o `Database` aberto, testável com
`openDatabase(":memory:")`. Linha ausente vira `AppError` NOT_FOUND (6).
Escritas conjuntas vão em `db.transaction()`.

Command:

```ts
run: () => {
  const db = openDatabase();
  try {
    const orders = listOrders(db);
    return { data: { count: orders.length, orders }, text: () => formatOrders(orders) };
  } finally { db.close(); }
},
```

Na tool MCP, `isError: true` para `AppError` esperado.

Testes:

```ts
let db: Database;
beforeEach(() => { db = openDatabase(":memory:"); });
afterEach(() => db.close());
```

## Compatibilidade

Starter kit a partir da v0.9.0, com specs em Markdown puro e sem command
`spec`. Caminhos citados: `template/db/`, `template/README.md`,
`src/config/paths.ts`, `src/cli/commands.ts`, `docs/configuration.md` e
`docs/cli.md`. Confira com `bun run validate`.
