# termfy-database no kit Go

Complementa o `SKILL.md`, o `migrations.md` e o `repositories.md` com os
caminhos, as APIs e os comandos do `termfy-starter-kit-go`. As seções
seguem a ordem da skill.

## Leia antes

- Os stubs `template/db/database.go`, `template/db/migrations/0001-create-notes.sql`,
  `template/db/repository.go`, `template/db/command.go`,
  `template/db/repository_test.go` e `template/README.md`.
- `internal/config/paths.go`, para a pasta de dados do app.

## Regras

1. A pasta do banco é `db` sob `internal/`.
2. O caminho vem de `DatabasePath()`.
3. Migrations ficam em `db/migrations/NNNN-<name>.sql`, sob `internal/`,
   embutidas no binário com `//go:embed migrations/*.sql`.
4. A abertura é `OpenDatabase(path, true)`.
5. Use `modernc.org/sqlite` (Go puro, já declarado em `go.mod`, mantendo
   `CGO_ENABLED=0`); não acrescente driver com CGO nem ORM.
6. Repositórios ficam em `db/<resource>.go`, sob `internal/`.
7. Segredos ficam no cofre (`config.GetCredential()`).
8. Erros do SQLite viram `*app.Error` (`app.ClassifyFSError` ou
   `app.NewError`).
9. Testes usam `OpenDatabase(":memory:", true)`.
10. O backup é feito por `Migrate()` com `VACUUM INTO`.

## Passos

1. Copie `template/db/database.go` para `db/database.go` sob `internal/` e
   remova a linha `//go:build termfytemplate`.
2. Copie `template/db/migrations/0001-create-notes.sql` como modelo de
   migration inicial sob `internal/` em `db/migrations/`.
3. Crie a migration da spec em `db/migrations/NNNN-<name>.sql`, sob
   `internal/`, numerada a partir de `0001`.
4. Crie o repositório em `db/<resource>.go`, sob `internal/`, a partir de
   `template/db/repository.go`, removendo `//go:build termfytemplate`.
5. Copie `template/db/command.go` para `db.go` em `internal/cli/commands/`,
   remova `//go:build termfytemplate`, ajuste o pacote para `commands` com
   import do novo pacote `db` e registre `DBCommand()` em `Root()`
   (`internal/cli/commands/root.go`).
6. Abra o banco no `Run` e feche com `defer db.Close()`.
7. Escreva os testes a partir de `template/db/repository_test.go` em
   `db/<resource>_test.go` sob `internal/`, removendo
   `//go:build termfytemplate`.
8. Rode `make build` e execute o binário de `dist/` numa pasta vazia com
    `<BIN>_HOME` temporário.
9. Rode `make validate`.

## Migrations

```text
internal/
  db/
    database.go              OpenDatabase(), Migrate(), MigrationStatus(), Migrations()
    migrations/
      0001-create-orders.sql
      0002-add-orders-status.sql
    orders.go                repositório da tabela orders
    orders_test.go           testes com :memory:
```

Ao abrir com `apply = true`, `OpenDatabase(path, true)` carrega os arquivos
SQL embutidos via `embed.FS` em ordem numérica, valida com `CheckMigrations`
e aplica as migrations pendentes.

Exemplo de `0001-create-orders.sql`:

```sql
CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  external_id TEXT NOT NULL UNIQUE,
  total_cents INTEGER NOT NULL,
  created_at TEXT NOT NULL
) STRICT;
CREATE INDEX orders_created_at ON orders (created_at);
```

`CheckMigrations()` recusa versão fora de sequência, duplicada e SQL vazio.
O backup com `VACUUM INTO` (`data.db.v<versão>.bak`) e a recusa de banco
mais novo (`PRAGMA user_version > latest`) são feitos por `Migrate()`; o
teste roda `Migrate()` de novo para conferir idempotência.

## Repositórios

```go
package db

import (
    "database/sql"
    "fmt"

    "github.com/promovaweb/termfy-starter-kit-go/internal/app"
)

// Order is one row of the orders table.
type Order struct {
    ID         int64  `json:"id"`
    ExternalID string `json:"externalId"`
    TotalCents int64  `json:"totalCents"`
    CreatedAt  string `json:"createdAt"`
}

// ListOrders lists orders, newest first, up to limit.
func ListOrders(db *sql.DB, limit int) ([]Order, error) {
    if limit <= 0 {
        limit = 50
    }
    rows, err := db.Query(
        "SELECT id, external_id, total_cents, created_at FROM orders ORDER BY created_at DESC, id DESC LIMIT ?",
        limit,
    )
    if err != nil {
        return nil, err
    }
    defer rows.Close()
    orders := []Order{}
    for rows.Next() {
        var o Order
        if err := rows.Scan(&o.ID, &o.ExternalID, &o.TotalCents, &o.CreatedAt); err != nil {
            return nil, err
        }
        orders = append(orders, o)
    }
    return orders, rows.Err()
}

// GetOrder returns one order or raises NOT_FOUND.
func GetOrder(db *sql.DB, id int64) (Order, error) {
    var o Order
    err := db.QueryRow(
        "SELECT id, external_id, total_cents, created_at FROM orders WHERE id = ?",
        id,
    ).Scan(&o.ID, &o.ExternalID, &o.TotalCents, &o.CreatedAt)
    if err == sql.ErrNoRows {
        return Order{}, app.ErrNotFound(fmt.Sprintf("Order %d not found.", id))
    }
    return o, err
}
```

A função recebe o `*sql.DB` aberto, testável com
`OpenDatabase(":memory:", true)`. Linha ausente vira `app.ErrNotFound`
(código 6). Escritas conjuntas vão em `tx, err := db.Begin()` com rollback
em erro e `tx.Commit()`.

Command:

```go
// Inside Run of a CLI command:
file, err := db.DatabasePath()
if err != nil {
    return cli.Result{}, err
}
conn, err := db.OpenDatabase(file, true)
if err != nil {
    return cli.Result{}, err
}
defer conn.Close()
orders, err := db.ListOrders(conn, 50)
if err != nil {
    return cli.Result{}, err
}
return cli.Result{
    Data: map[string]any{"count": len(orders), "orders": orders},
    Text: fmt.Sprintf("%d order(s)", len(orders)),
}, nil
```

Na tool MCP, converta `*app.Error` esperado em resultado com `IsError: true`
via `errorResult(appErr.Message)`.

Testes:

```go
conn, err := OpenDatabase(":memory:", true)
if err != nil {
    t.Fatal(err)
}
defer conn.Close()
```

## Compatibilidade

Starter kit Go a partir da v0.1.0, com `modernc.org/sqlite` em `go.mod`,
specs em Markdown puro e sem command `spec`. Caminhos citados:
`template/db/`, `template/README.md`, `internal/config/paths.go`,
`internal/cli/commands/root.go`, `docs/configuration.md` e `docs/cli.md`.
Confira com `make validate` e `make test-template`.
