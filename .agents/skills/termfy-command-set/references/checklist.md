# Checklist da família de commands

Os arquivos, as APIs e os comandos citados por item estão no guide da
linguagem (`references/<stack>/guide.md`), seção "Checklist".

## Contrato

- [ ] A Surface da spec aberta lista apenas os verbos pedidos e suas
  opções, dados e códigos; Behavior e Design descrevem a família.
- [ ] Tools e screen estão declaradas nos modos combinados com a pessoa.
- [ ] Credenciais têm nome e consumidores; settings têm key, tipo e padrão.
- [ ] Cada entrega é um item de Tasks com a tag da skill responsável.
- [ ] A superfície do `CLISPEC.md` continua sem a família enquanto a spec
  está aberta; ela entra só ao fechar a spec.

## CLI

- [ ] O agrupador usa a definição de command, `subcommands` e descrição em inglês.
- [ ] Cada folha usa `run`, `data`, `text`, `examples` e `exitCodes` próprios.
- [ ] Defaults e limites são aplicados em `run` e conferidos em testes.
- [ ] `--json` é herdado das options globais, sem cópia na família.
- [ ] A família foi registrada no registro de commands.
- [ ] Testes de CLI ou arquivos próprios conferem stdout, stderr e exit
  code de cada verbo.

## MCP

- [ ] Tools usam as mesmas funções de domínio da CLI.
- [ ] O schema de entrada valida e descreve cada campo.
- [ ] O catálogo de `mcp --list` contém `name` e `description` de cada tool.
- [ ] A função de registro é chamada pelo registro geral do servidor MCP.
- [ ] `mcp --list` e a listagem de tools pelo client mostram os mesmos nomes novos.
- [ ] A chamada pelo client cobre sucesso, entrada inválida e falha prevista.
- [ ] O JSON de `content` corresponde a `structuredContent` nas respostas
  estruturadas. Uma tool de gravação nunca abre confirmação de terminal.
- [ ] Os testes de MCP encerram client e transporte.

## TUI

- [ ] A screen está no registro de telas.
- [ ] A `table` da coleção está montada e recebe o tema da screen.
- [ ] Lista vazia, carregamento, falha e sucesso usam `stateView`.
- [ ] As ações `n` criar, `return` detalhe, `d` apagar e `r` recarregar
  estão em `actions`, com `keys`, `description` e `icon`.
- [ ] `n` usa `ctx.prompt` com `validate`; `d` usa `ctx.confirm` com
  `danger: true` e mostra o item afetado.
- [ ] A screen descarta respostas antigas após `onLeave` e após refresh.
- [ ] `up`, `down`, `j`, `k` e `return` atuam sobre a seleção correta.
- [ ] Em `compact` a tela mostra uma visão por vez, com ação de voltar.
- [ ] Teclas globais, paleta e encerramento continuam funcionando.
- [ ] O renderer de teste, com a TUI montada, cobre frame e navegação,
  como os testes de TUI e de lista do kit.
- [ ] O teste espera a carga controlada terminar antes de capturar o frame;
  não usa pausas arbitrárias para esconder uma condição de concorrência.
- [ ] A [checklist de qualidade](../../termfy-tui/references/quality-checklist.md)
  da skill `termfy-tui` foi aplicada.

## Integração e encerramento

- [ ] A tool nova responde pela API HTTP com o scope certo, e a página
      própria existe quando a spec pede.
- [ ] CLI, MCP e TUI usam a mesma fonte controlada e devolvem os mesmos
  resultados de domínio. Se houver HTTP, use o dublê de `termfy-api`.
- [ ] Dados pessoais e tokens não aparecem em outputs, frames ou logs.
- [ ] Cada modo usa pasta temporária de configuração; não lê o cofre pessoal.
- [ ] `docs/cli.md`, `docs/mcp.md`, `docs/tui.md` e, se necessário,
  `docs/configuration.md` descrevem o comportamento implementado.
- [ ] O OpenCLI foi regenerado em `docs/opencli.json` e o diff foi revisado.
- [ ] Testes, conferência de tipos e conferência de docs passaram.
- [ ] Os itens entregues foram marcados com `[x]` no arquivo da spec. Itens
  não implementados continuam com `[ ]`.
- [ ] A validação completa passou após todas as alterações.
- [ ] Antes de fechar a spec, a conferência manual descrita em
  `references/spec-contract.md` da skill `termfy-spec` foi feita.

Ao aplicar esta checklist, marque os itens de Tasks e Tests da spec aberta
em `specs/`. Não edite a cópia instalada desta referência para registrar
progresso.
