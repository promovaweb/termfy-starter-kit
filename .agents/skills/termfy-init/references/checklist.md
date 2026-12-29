# Checklist do bootstrap

Os comandos de cada item estão no guide da linguagem
(`references/<stack>/guide.md`), na mesma ordem.

## Antes

- [ ] O runtime da linguagem responde na versão mínima do kit.
- [ ] `git status --short` sem mudanças alheias ao trabalho.
- [ ] Nome do executável validado: `^[a-z][a-z0-9-]{1,39}$`.

## Depois do bootstrap

- [ ] Metadados do binário: nome, `bin`, `description`, identidade e repositório atualizados.
- [ ] `.env.example`: variáveis com o novo prefixo.
- [ ] `README.md`, `AGENTS.md`, `CHANGELOG.md` e `.github/workflows/*.yml` sem a palavra `termfy` fora de citações ao framework e ao starter kit.
- [ ] A conferência de skills confirma as skills do framework em `.agents/skills/` e no `skills-lock.json`.
- [ ] `--version` imprime o nome do binário e a versão dos metadados.
- [ ] `about --json` traz `data.author`, `data.site` e `data.repository` preenchidos.
- [ ] O projeto ainda não tem `CLISPEC.md` nem `specs/`: o bootstrap não cria nenhum dos dois.
- [ ] A `termfy-clispec` foi chamada em seguida, escreveu o `CLISPEC.md` com `bin` e `description` iguais aos dos metadados e criou as specs iniciais em `specs/`.
- [ ] O OpenCLI regenerado em `docs/opencli.json` traz a nova identidade.
- [ ] `config path` aponta para `~/.<bin>/`.

## O que o bootstrap não faz

- Não altera o código nem `docs/`: ambos leem o manifesto em tempo de execução.
- Não cria credenciais nem settings.
- Não escreve o `CLISPEC.md` do produto nem as specs; isso fica com a `termfy-clispec` e a `termfy-spec`.
- Não faz commit. O primeiro commit é seu, com a mensagem `release: <bin> v<version>`, com a versão dos metadados.

## Erros comuns

| Sintoma | Causa | Ação |
| --- | --- | --- |
| `--version` ainda mostra `termfy` | os metadados não foram regravados | confira permissões e rode o bootstrap de novo |
| teste de CLI falha em `--help` | comando removido do registro | registre de novo ou ajuste o teste |
| a conferência do OpenCLI falha | registro mudou | regenere o OpenCLI e faça commit do `docs/opencli.json` |

## Manutenção isolada

- [ ] O agente executou a instalação, atualização ou reparo solicitado.
- [ ] A origem no lock continua sendo o framework oficial.
- [ ] As skills de outras bibliotecas foram preservadas.
- [ ] Os links dos agentes e a faixa de compatibilidade foram conferidos.
- [ ] A identidade do produto, o `CLISPEC.md` e as specs de `specs/` foram preservados.
- [ ] O agente reabriu as instruções atualizadas.
