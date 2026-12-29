# termfy-config no kit Bun

Complementa o `SKILL.md`, o `settings-keys.md` e o `security-model.md` com
os caminhos, as APIs e os comandos do `termfy-starter-kit-bun`. As seções
seguem a ordem da skill.

## Leia antes

- `src/config/paths.ts`, `src/config/settings.ts`, `src/config/crypto.ts`
  e `src/config/credentials.ts`.

## Regras

2. O schema de settings é `SETTINGS_SCHEMA`, em `src/config/settings.ts`.
4. A leitura de credencial é `getCredential(name)`, que lança `AppError`
   com código 4 quando o valor não existe.

## Passos para uma chave de configuração

1. Acrescente a definição em `SETTINGS_SCHEMA`.
2. Leia o valor com `getPath(readSettings(), "group.key")`.
4. Teste em `tests/config.test.ts` (conversão e padrão).
5. Rode `bun run validate` ao concluir o escopo inteiro.

### Declaração

```ts
import type { SettingDefinition } from "../config/settings.ts";

export const extraSettings: readonly SettingDefinition[] = [
{
  key: "api.timeoutMs",
  type: "number",
  default: 10000,
  description: "Maximum API response wait time in milliseconds.",
},
{
  key: "output.language",
  type: "enum",
  default: "pt-BR",
  values: ["pt-BR", "en"],
  description: "Language of text messages.",
},
];
```

Acrescente essas definições a `SETTINGS_SCHEMA` em `src/config/settings.ts`.
Em `config set`, o tipo `number` converte com `Number(text)`.

### Leitura

```ts
import { readSettings, getPath } from "../config/settings.ts";

const timeout = Number(getPath(readSettings(), "api.timeoutMs") ?? 10000);
```

`readSettings()` mescla o arquivo com os padrões.

## Passos para consumir uma credencial

1. Documente o nome na `longDescription` do comando que a usa.
2. Chame `getCredential(name)` no início de `run` do comando ou do
   callback registrado por `server.registerTool`, antes de qualquer efeito.
3. No registro do comando, acrescente `ExitCode.CREDENTIALS` em
   `exitCodes`.

## Regras de código

Complementa a seção de mesmo nome de `../security-model.md`:

- Nunca `console.log(value)`, nem em modo debug.
- `mask()` para qualquer exibição sem `--reveal`.
- `credentials_status` expõe `vaultStatus()`; em falha, `vaultStatus()`
  pode devolver lista vazia.

## Compatibilidade

Starter kit a partir da v0.10.0 (tema `terminal` em `tui.theme`; specs em
Markdown puro, sem command `spec`). Caminhos citados: `src/config/paths.ts`,
`src/config/settings.ts`, `src/config/crypto.ts`,
`src/config/credentials.ts`, `tests/config.test.ts` e `docs/configuration.md`.
