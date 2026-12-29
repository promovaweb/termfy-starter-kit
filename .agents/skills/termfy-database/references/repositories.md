# Repositórios

Um repositório reúne o SQL de uma tabela. Commands, tools MCP e screens
chamam as mesmas funções, então os quatro modos leem e gravam do mesmo jeito.
O código de exemplo de cada linguagem está em `references/<stack>/guide.md`,
seção "Repositórios".

## Forma

O repositório de `orders` declara o tipo de domínio `Order` (`id`,
`externalId`, `totalCents`, `createdAt`), o tipo da linha (`id`,
`external_id`, `total_cents`, `created_at`), a conversão de linha para
domínio e funções como `listOrders(db, limit = 50)`, que roda:

```sql
SELECT id, external_id, total_cents, created_at FROM orders ORDER BY created_at DESC LIMIT $limit
```

## Regras

- A função recebe o banco aberto. Isso permite testar com um banco em
  memória (`:memory:`) e reaproveitar a conexão num command que faz várias
  operações.
- Statements preparados com valores vinculados, na sintaxe do guide da linguagem.
  Nunca concatene valores no SQL.
- Linhas em snake_case viram objetos em camelCase, com tipos declarados.
- Linha ausente: erro de aplicação NOT_FOUND (6) com o id na mensagem.
- Várias escritas que precisam acontecer juntas vão numa transação.
- `INSERT ... RETURNING` devolve a linha criada sem uma segunda consulta.

## Uso nos modos

Command: abra o banco na execução, chame a função do repositório, devolva
`data` com `count` e `orders` e o texto formatado, e feche o banco ao fim,
mesmo em erro.

Tool MCP: mesma chamada, com o resultado em `structuredContent` e
`isError: true` para erro de aplicação esperado. Screen da TUI: abra o banco
ao carregar os dados da aba e feche ao terminar a leitura; não mantenha a
conexão aberta entre renders.

## Testes

Um banco em memória por teste, aberto antes e fechado depois de cada caso.
Cubra inserção, listagem, leitura, remoção, linha ausente e a ordem da
listagem. Para commands, rode o binário em subprocesso com `<BIN>_HOME`
apontando para uma pasta temporária e confira que `data.db` aparece lá.
