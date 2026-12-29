# termfy-web no kit Go

O `termfy-starter-kit-go` v0.1.0 ainda não possui modo web (servidor HTTP,
autenticação nem interface web). Ele entrega CLI, TUI e servidor MCP via
stdio. O modo web chega na v0.2.0 do kit Go.

## O que fazer

Quando `termfy.toml` declarar `stack = "go"` (ou o projeto usar
`termfy-starter-kit-go` v0.1.0):

1. Avise a pessoa que o kit Go v0.1.0 ainda não inclui o modo web e que esse
   modo está previsto para a v0.2.0.
2. Pare a execução desta skill sem criar rotas, páginas, pastas web ou
   arquivos de servidor HTTP ad-hoc.
3. Se a pessoa quiser avançar na mesma entrega pelos modos disponíveis hoje,
   ofereça expor a funcionalidade pela CLI (`termfy-cli`), pelo MCP
   (`termfy-mcp`) ou pela TUI (`termfy-tui`).

## Compatibilidade

Starter kit Go v0.1.0: sem modo web. Acompanhe a chegada do modo web na
v0.2.0 do `termfy-starter-kit-go`.
