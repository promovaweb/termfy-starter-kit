---
name: termfy-api
description: Integra serviços externos com client HTTP compartilhado, credenciais no cofre, configuração tipada, timeout, retries limitados e testes contra um servidor HTTP local.
---

# Integrar um serviço externo

Use esta skill para implementar o acesso HTTP de um serviço consumido pelo
CLI, pela TUI ou pelo MCP. Crie no código do binário o módulo novo do
client, um por serviço, e o arquivo de teste novo do serviço. Esses destinos
são entregas do projeto derivado, não arquivos já fornecidos pelo starter
kit; o guide da linguagem diz onde ficam.

## Linguagem do projeto

Leia `stack` em `termfy.toml`, na raiz do projeto. Sem esse arquivo,
`go.mod` indica Go e `package.json` indica Bun; com os dois presentes,
pergunte à pessoa. Abra `references/<stack>/guide.md` antes de editar: ele
traz os caminhos, as APIs e os comandos daquela linguagem. Se a pasta não
existir nesta skill, avise que a linguagem ainda não é atendida e pare.

## Leia antes

- A spec aberta em `specs/` (status `in_progress`): a Surface com
  commands, settings e credenciais do serviço, Behavior, Design e os itens
  `#termfy-api` de Tasks e Tests. A seção Surface do `CLISPEC.md` mostra o
  que já foi entregue.
- `docs/configuration.md` e `docs/cli.md`.
- Os arquivos de cofre, settings, caminhos, erros e exit codes, e o teste
  de configuração que isola pasta e cofre, listados no guide da linguagem.
- [Contrato do client](references/client-contract.md).
- [Testes do client](references/client-tests.md).
- A documentação oficial do serviço para autenticação, endpoints,
  paginação, limites e idempotência. Não suponha contratos ausentes.

## Regras

1. Implemente somente as operações previstas na spec aberta, seguindo o
   Behavior e o Design dela. Se faltar contrato, revise a spec com
   `termfy-spec` antes de implementar.
2. Centralize as requests HTTP no client. Exporte funções de domínio com
   parâmetros e resultados tipados, compartilhadas pelos quatro modos. Não
   importe o registry CLI, o servidor MCP nem componentes TUI no client.
3. Leia o token do cofre pelo nome `<service>.token`, substituindo o
   marcador por uma string literal, como `shop.token`. Não receba tokens
   por arguments, options ou campos de tools. Preserve o erro de aplicação
   de configuração e credenciais, sem convertê-lo em falha de rede.
4. Declare `<service>.baseUrl` no schema de settings com `key`, `type`,
   `default` e `description`, e leia a URL pelo caminho da key. Valide
   protocolo e origem antes de enviar a credencial. Permita HTTP local
   somente no contexto de teste; use HTTPS no serviço real.
5. Use um sinal de timeout novo em cada tentativa. Limite tentativas e
   tempo total. Faça retries para falhas de rede e 5xx apenas quando repetir
   a operação não duplicar efeitos. Não repita gravações sem idempotência
   documentada pelo serviço.
6. Converta HTTP não bem-sucedido e falhas de transporte esgotadas no erro
   de rede do kit, com mensagem e `details`, que sai com o exit code de rede
   ou API (5). Inclua status e corpo resumido e sanitizado nos `details`
   quando houver resposta. Nunca inclua token, cookies, headers de
   autenticação ou dados pessoais. Consulte os limites na referência do
   client.
7. Trate paginação e 429 explicitamente. Não faça loops sem teto nem
   percorra todas as páginas quando o pedido solicitar apenas uma.
8. Use um servidor HTTP local em loopback nos testes. Nenhum teste depende
   da API real ou do cofre da pessoa. Não faça requests ao importar o
   módulo.

## Passos

1. Rode `git status --short` e preserve mudanças existentes. Liste operações,
   endpoints, limites, formato de resposta e itens da spec a implementar.
2. Crie o módulo do client do serviço. Separe montagem da request, execução
   com timeout, retries, validação e normalização.
3. Acrescente a key de URL ao schema de settings. Confira que a key, a
   credencial e seus consumidores estão na Surface da spec aberta; o
   `CLISPEC.md` recebe essas entradas quando a spec fecha. Use
   `termfy-config` para manter o mesmo contrato de armazenamento.
4. Implemente a leitura do token e URL em tempo de chamada. Crie erros de
   transporte com as funções de erro do kit; não encerre o processo no
   client.
5. Crie o teste do serviço, seguindo a referência de testes. Confira
   sucesso, autenticação enviada, query, payload, timeout, retries, erro
   final, sanitização, paginação e ausência de repetição de gravações.
6. Use o client nos consumidores previstos. Nos commands, declare os exit
   codes de credenciais (4), configuração (3) e rede ou API (5) quando
   aplicáveis. Nas tools, transforme falhas previstas em `isError: true`; na
   TUI, apresente estado de erro sem expor segredos.
7. Documente a configuração em `docs/configuration.md` e o uso nos capítulos
   existentes que cobrem os consumidores. Rode os testes e a conferência de
   tipos. Se a CLI mudar, regenere o OpenCLI antes da validação completa.
8. Marque `[x]` somente nos itens implementados e testados, editando o
   arquivo da spec em `specs/`. Não mexa na superfície do `CLISPEC.md`
   enquanto a spec está aberta. Mantenha `in_progress` enquanto houver
   entregas pendentes. Registre desvios em `## Notes` da spec. Com todos
   os itens marcados, feche a spec pelo ciclo de `termfy-spec`: faça a
   conferência manual descrita em `references/spec-contract.md` daquela
   skill, aplique a Surface às tabelas do `CLISPEC.md` e troque o status
   para `done`.

## Marcos

Contrato do serviço confirmado; client compartilhado pronto; credencial e
URL declaradas; testes locais passando; consumidores conferidos; itens da spec
marcados e validação completa com saída 0 ao concluir o escopo inteiro.

## Saída

Liste arquivos criados ou alterados, operações integradas, política de
retries e timeout, key de configuração, nome da credencial e resultados
dos testes. Informe pendências sem imprimir valores de credenciais.

## Compatibilidade

A versão mínima do kit e os caminhos citados de cada linguagem estão em
`references/<stack>/guide.md`. Caminhos comuns citados:
`docs/configuration.md` e `docs/cli.md`.
