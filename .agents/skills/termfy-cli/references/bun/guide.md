# termfy-cli no kit Bun

Complementa o `SKILL.md` e as referências da skill com os caminhos, as APIs
e os comandos do `termfy-starter-kit-bun`. As seções seguem a ordem da
skill.

## Leia antes

- `src/cli/registry.ts` (tipos) e `src/cli/commands/config.ts` (exemplo
  completo com subcomandos).

## Regras que não mudam

3. O erro de aplicação é `AppError`, criado por `error.usage`,
   `error.config`, `error.credentials`, `error.network`, `error.notFound`,
   `error.permission`. Nunca `process.exit` dentro de um comando.
4. Leia segredos com `readSecret(label)` ou `--stdin` e grave com
   `setCredential()`. Para consumir uma API, chame `getCredential(name)`.
6. Progresso e avisos vão para `ctx.stderr`.
7. A verificação de ambiente fica em `src/cli/commands/doctor.ts`.

## Passos

2. Copie `template/command/example.ts` para `src/cli/commands/<nome>.ts` e
   ajuste os imports para caminhos relativos ao novo local.
4. Registre em `src/cli/commands.ts`.
5. Escreva ou ajuste testes em `tests/cli.test.ts` (subprocesso real) e, para
   lógica pura, em um arquivo próprio.
6. Rode `bun run opencli` e revise o diff de `docs/opencli.json`.
7. Rode `bun run validate`, também ao concluir o escopo inteiro.

## Contrato de um comando

Um comando é um objeto `Command` (ver `src/cli/registry.ts`). O campo `run`
tem a forma `(ctx) => Result | Promise<Result>`.

`ctx.args` traz os posicionais validados; `ctx.options` traz as opções pelo
nome longo sem o prefixo `--` (`--no-color` vira `ctx.options["no-color"]`);
`ctx.json` indica o formato; `ctx.stderr` recebe progresso; `ctx.interactive`
diz se stdin e stdout são TTY. `OptionDefinition.default` é metadado; o
parser não o aplica a `ctx.options`. Resolva o padrão em `run`, por exemplo
`Number(ctx.options.limit ?? 10)`.

Exemplo de resultado para um arquivo em `src/cli/commands/`:

```ts
import type { Result } from "../registry.ts";
import { table } from "../format.ts";
import { ExitCode } from "../../app/exit-codes.ts";

export function keyValueResult(key: string, value: string): Result {
  return {
    data: { key, value },
    text: () => table([[key, value]]),
    code: ExitCode.SUCCESS,
  };
}
```

| Atalho de erro | Função |
| --- | --- |
| usage | `error.usage` |
| config | `error.config` |
| credentials | `error.credentials` |
| network | `error.network` |
| notFound | `error.notFound` |
| permission | `error.permission` |
| noTty | `error.noTty` |
| mcp | `error.mcp` |
| interrupted | `error.interrupted` |

Para erros de sistema de arquivos, `classifyFsError(e, fallback, context)`
converte `code` do Node em família.

## Formatação de texto

Use `src/cli/format.ts`:

- `table([[key, value]])` para pares alinhados;
- `section("Title")` para cabeçalhos;
- `blocks(a, b, c)` para juntar com linha em branco, ignorando vazios;
- `color.ok`, `color.warn`, `color.error`, `color.dim`, `color.strong`, `color.code`.

A máscara de segredos é `mask(value)`.

## OpenCLI

O documento é gerado por `src/cli/opencli.ts`. `bun run opencli` grava
`docs/opencli.json`; `bun run opencli:check` falha quando o arquivo divergir
do registro.

## Compatibilidade

Starter kit a partir da v0.9.0 (specs em Markdown puro, sem command
`spec`). Caminhos citados: `src/cli/registry.ts`,
`src/cli/commands.ts`, `src/cli/commands/*.ts`, `template/command/example.ts`,
`tests/cli.test.ts`, `docs/cli.md` e `docs/opencli.json`.
