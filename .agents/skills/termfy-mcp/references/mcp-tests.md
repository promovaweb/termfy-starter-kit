# Testes do servidor MCP

Teste as operações pelo client do SDK, além de testar serviços isolados.
Isso exercita registro, validação, serialização, descoberta e comportamento
de erro que uma chamada direta ao handler não cobre.

## Camadas

| Camada | O que comprova |
| --- | --- |
| Serviço isolado | Regra do domínio, permissões, projeção e persistência |
| Transporte em memória | Contratos MCP e conversa entre o client e o servidor do SDK |
| Subprocesso stdio | Inicialização, negociação e troca de mensagens pelo transporte |
| Binário compilado | Empacotamento, documentos embutidos, runtime e encerramento |
| Cliente usado pelo produto | Descoberta e apresentação na integração escolhida |

As receitas de teste de cada linguagem estão listadas em
`references/<stack>/guide.md`. Um teste de receita que inicia um servidor
de exemplo não afirma validar o entry point do binário, o runtime do kit nem
executáveis publicados.

## Matriz por interface

Para tools, cubra sucesso, argumentos ausentes, limite inválido, falha de
domínio, exceção com segredo fictício, saída estruturada e cancelamento.
Para listas, percorra todas as páginas, confira ordem e ausência de repetição.
Adicione lista vazia, primeira e última página e cursor desconhecido.

Para resources, confira descoberta, templates, MIME, URI e parâmetros
inválidos. Para prompts, confira argumentos obrigatórios, conteúdo retornado
e ausência de efeitos externos ao recuperar as mensagens.

Compare catálogo local e descoberta do servidor. Nas receitas, nomes das
tools e prompts são comparados e as instâncias do template são consultadas.
No produto, inclua também a saída real de `mcp --list` e a documentação.

## Isolamento e cleanup

Crie Client, servidor e fixtures por teste. Feche conexões em `finally`,
inclusive quando uma asserção falhar. Para testes do binário, use uma pasta
temporária na variável `<BIN>_HOME` do produto; não substitua `HOME`.
Restaure o ambiente e remova a pasta ao terminar.

No subprocesso, capture o stderr, consuma o stream e guarde apenas uma
cauda limitada de diagnóstico. Não descarte o stderr como padrão de
investigação. Não registre credenciais nem todo o ambiente herdado.

## Receitas conferidas pelo Hub

O Hub confere as receitas de cada linguagem com um comando próprio, descrito
no guide da linguagem. As versões verificadas ficam em
[compatibilidade](sources-and-compatibility.md). Após integrar a receita, execute também os testes e a validação do projeto
consumidor. Não marque testes do binário como concluídos usando apenas a
suíte isolada das receitas.

## Inspector

O agente executa o Inspector no diretório do projeto, com o comando de
desenvolvimento do binário e o argument `mcp`:

```bash
npx @modelcontextprotocol/inspector <comando de desenvolvimento> mcp
```

O comando de cada linguagem está no guide.

Confira Tools, Resources e Prompts. Teste uma chamada válida e uma inválida
de cada interface adicionada. Preserve a proteção de acesso do Inspector.
Para configurações de Claude Code, Codex e outros hosts, use
`termfy-mcp-client` e consulte a versão do cliente efetivamente instalado.
