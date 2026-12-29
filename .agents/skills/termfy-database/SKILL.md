---
name: termfy-database
description: Adiciona armazenamento SQLite a um binário Termfy somente quando a pessoa pede, com o banco em ~/.<bin>/data.db, schema gerido por migrations embutidas no binário, repositórios compartilhados por CLI, MCP e TUI e testes com banco em memória.
---

# Guardar dados em SQLite

Use esta skill quando uma spec aberta pedir que o binário guarde dados
entre execuções: histórico, cache, fila, registros próprios. O esqueleto do
starter kit não tem banco, e um binário só ganha um quando a pessoa disser
que precisa. As preferências seguem o formato TOML definido pela skill
`termfy-config`. O cofre guarda os segredos e o banco guarda os dados do domínio.

O starter kit traz os stubs em `template/db/`: abertura do banco, registro
de migrations, uma migration de exemplo, um repositório, o command `db` e
um teste. Esta skill copia o que a spec pede, cria as tabelas por
migration e liga os repositórios aos commands, tools e screens.

## Linguagem do projeto

Leia `stack` em `termfy.toml`, na raiz do projeto. Sem esse arquivo,
`go.mod` indica Go e `package.json` indica Bun; com os dois presentes,
pergunte à pessoa. Abra `references/<stack>/guide.md` antes de editar: ele
traz os caminhos, as APIs e os comandos daquela linguagem. Se a pasta não
existir nesta skill, avise que a linguagem ainda não é atendida e pare.

## Leia antes

- `AGENTS.md` do repositório.
- A spec aberta em `specs/NNNN-slug.md`, em especial o Design e a seção
  Surface: tabelas, colunas, consultas e a migration nova.
- `template/README.md` e os stubs de `template/db/` listados no guide da
  linguagem.
- `references/migrations.md`: regras de criação e evolução do schema.
- `references/repositories.md`: SQL, tipos, erros e uso nos quatro modos.
- O arquivo de caminhos do kit, para a pasta de dados do app.

## Regras

1. Sem pedido, sem banco. Se a spec não fala em guardar dados, não crie a
   pasta `db` no código do binário. Se a necessidade aparecer no meio do
   trabalho, volte à `termfy-spec` para registrar a mudança antes de
   implementar.
2. Um arquivo por binário: `~/.<bin>/data.db`, na pasta de dados do app,
   obtido pela função de caminho do banco. `<BIN>_HOME` redireciona a pasta
   em testes e CI. Não aceite outro caminho por flag ou setting sem a spec
   pedir.
3. O schema muda só por migration. Uma migration por arquivo em
   `db/migrations/NNNN-<name>`, dentro do código do binário, versões a
   partir de 1, em sequência, registradas no índice de `db/migrations/`.
   Migration publicada em release nunca é editada; mudança de tabela é
   migration nova.
4. As migrations ficam embutidas no binário: cada arquivo é importado
   estaticamente pelo registro. Não leia SQL do disco nem monte a lista com
   import dinâmico; o binário compilado roda onde o repositório não existe.
5. A abertura do banco aplica as migrations pendentes ao abrir, liga foreign
   keys e usa WAL. Um banco mais novo que o binário é recusado com exit
   code 3.
6. Use o driver SQLite que o runtime do kit já traz; não acrescente driver
   ou ORM às dependências.
7. SQL só nos repositórios (`db/<resource>` dentro do código do binário),
   com statements preparados e valores sempre vinculados por parâmetro, na
   sintaxe do guide da linguagem. Commands, tools e
   screens chamam as funções do repositório; nenhum deles monta SQL.
8. Segredos nunca vão para o banco; ficam no cofre.
9. Erros do SQLite viram erro de aplicação: CONFIG (3) para banco ilegível
   ou schema incompatível, PERMISSION (7) para pasta sem acesso, NOT_FOUND
   (6) para linha ausente. Nenhum stack trace do driver chega à pessoa.
10. Testes abrem o banco em memória (`:memory:`), um banco por teste, sem
    tocar em `~/.<bin>/`.
11. As tabelas fazem parte da superfície. A seção `## Surface` da spec
    lista cada tabela adicionada, alterada ou removida, com colunas, tipo
    (`INTEGER`, `REAL`, `TEXT`, `BLOB`, `ANY`), chave primária e `NOT NULL`.
    Ao fechar a spec, essas linhas vão para `### Storage` do `CLISPEC.md`.
    Nenhum script compara o schema: confira lendo as migrations.
12. Não há rollback. Antes de migrar um banco que já tem schema, a migração
    copia o arquivo para `data.db.v<versão>.bak`; preserve esse
    comportamento ao copiar o stub.

## Passos

1. Rode `git status --short` e leia a spec aberta em `specs/`. Confirme
   que ela pede armazenamento, que Surface lista as tabelas com as colunas
   e que o Design descreve a migration. Se faltar,
   volte à `termfy-spec`.
2. Na primeira vez no projeto: copie para a pasta `db` do código os stubs de
   abertura do banco e de migrations listados no guide da linguagem.
   Não copie a migration de exemplo de notes se a spec não pedir essa
   tabela; comece a lista com a primeira migration da spec.
3. Retire a migration de exemplo de notes do lugar que o guide indica
   e deixe a primeira migration da spec como a única da lista.
4. Crie a migration da spec em `db/migrations/NNNN-<name>`, com a próxima
   versão, e registre-a quando o guide pedir.
5. Crie o repositório de cada tabela em `db/<resource>`, a partir do stub
   de repositório.
6. Quando a spec pedir `db status` e `db migrate`, copie o stub do command
   `db` para a pasta de commands e registre-o no registro de commands. Os
   commands entram em Surface da spec e em `docs/cli.md`.
7. Ligue os repositórios aos commands, tools e screens da spec. Abra o
   banco na execução e feche ao fim, mesmo em erro.
8. Escreva os testes a partir do stub de teste, um arquivo por recurso:
   migrations do zero, operações do repositório, linha ausente e banco mais
   novo que o binário.
9. Documente o banco em `docs/configuration.md` (arquivo, quando é criado,
   como apagar) e os commands novos em `docs/cli.md`.
10. Rode o build e o binário gerado numa pasta vazia com `<BIN>_HOME`
    temporário, para comprovar que as migrations estão embutidas.
11. Confira à mão cada tabela de Surface contra as migrations: nome,
    colunas, tipo, chave primária e `NOT NULL` iguais aos do `CREATE TABLE`
    e dos `ALTER TABLE`. Corrija a spec ou a migration até baterem.
12. Rode a validação completa e marque `[x]` nas tarefas
    `#termfy-database` concluídas na spec.

## Marcos

Necessidade e tabelas confirmadas na spec; pasta `db` criada no código;
migration registrada; repositórios ligados aos quatro modos; testes em memória
verdes; binário compilado aplica as migrations fora do repositório;
validação verde.

## Saída

Relate as tabelas criadas, a versão do schema, os arquivos novos, os
commands, tools e screens que usam o banco, o resultado dos testes e do
binário compilado e os itens marcados na spec.

## Compatibilidade

A versão mínima do kit e os caminhos citados de cada linguagem estão em
`references/<stack>/guide.md`. Caminhos comuns citados: `template/db/`,
`template/README.md`, `docs/configuration.md` e `docs/cli.md`.
