# termfy-config no kit Go

Complementa o `SKILL.md`, o `settings-keys.md` e o `security-model.md` com
os caminhos, as APIs e os comandos do `termfy-starter-kit-go`. As seções
seguem a ordem da skill.

## Leia antes

- `internal/config/paths.go`, `internal/config/settings.go`,
  `internal/config/crypto.go` e `internal/config/credentials.go`.

## Regras

1. O schema de settings é `settingsSchema`, em `internal/config/settings.go`,
   exposto por `config.SettingsSchema()`.
2. A leitura de credencial é `config.GetCredential(name)`, que retorna
   `*app.Error` com `app.ExitCredentials` (código 4) quando o valor não
   existe.

## Passos para uma chave de configuração

1. Acrescente a definição em `settingsSchema` (`internal/config/settings.go`).
2. Leia o valor com `config.ReadSettings()` e `config.GetPath(settings, "group.key")`.
3. Teste em `internal/config/config_test.go` (conversão com `ConvertValue` e
   padrão em `DefaultSettings`).
4. Rode `make validate` ao concluir o escopo inteiro.

### Declaração

```go
package config

var extraSettings = []SettingDefinition{
    {
        Key:         "api.timeoutMs",
        Type:        SettingNumber,
        Default:     int64(10000),
        Description: "Maximum API response wait time in milliseconds.",
    },
    {
        Key:         "output.language",
        Type:        SettingEnum,
        Default:     "pt-BR",
        Values:      []string{"pt-BR", "en"},
        Description: "Language of text messages.",
    },
}
```

Acrescente essas definições ao slice `settingsSchema` em
`internal/config/settings.go`. Em `config set`, `ConvertValue` converte
`SettingNumber` com `strconv.ParseFloat` (preservando `int64` para inteiros)
e valida `SettingEnum` contra `Values`.

### Leitura

```go
package example

import "github.com/promovaweb/termfy-starter-kit-go/internal/config"

func readTimeoutMs() int64 {
    settings, err := config.ReadSettings()
    if err != nil {
        return 10000
    }
    if raw, ok := config.GetPath(settings, "api.timeoutMs"); ok {
        switch v := raw.(type) {
        case int64:
            return v
        case float64:
            return int64(v)
        }
    }
    return 10000
}
```

`config.ReadSettings()` migra `settings.json` legado para `settings.toml`
automaticamente e mescla o arquivo com `DefaultSettings()`.

## Passos para consumir uma credencial

1. Documente o nome na `LongDescription` do comando que a usa.
2. Chame `config.GetCredential(name)` no início de `Run` do comando ou do
   handler da tool MCP, antes de qualquer efeito.
3. No registro do comando, acrescente `app.ExitCredentials` em `ExitCodes`.

## Regras de código

Complementa a seção de mesmo nome de `../security-model.md`:

- Nunca use `fmt.Println(value)` nem `log.Println(value)`, mesmo em debug.
- Use `config.Mask(value)` para qualquer exibição sem `--reveal`.
- `credentials_status` expõe `config.VaultStatus()`; em falha de leitura,
  `VaultStatus()` devolve `Names` vazio sem expor segredos.

## Compatibilidade

Starter kit Go a partir da v0.1.0 (`settings.toml` como formato principal,
migração de `settings.json` legado, tema `terminal` em `tui.theme`, specs em
Markdown puro e sem command `spec`). Caminhos citados:
`internal/config/paths.go`, `internal/config/settings.go`,
`internal/config/crypto.go`, `internal/config/credentials.go`,
`internal/config/config_test.go` e `docs/configuration.md`.
