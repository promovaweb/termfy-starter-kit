# Fontes e compatibilidade

As versões conferidas do SDK, da biblioteca de schema e do kit de cada
linguagem estão em `references/<stack>/guide.md`, seção "Compatibilidade".
Executar receitas fora do binário não valida o binário compilado nem
substitui a suíte do starter kit.

## Ordem de consulta

1. Leia o manifesto de dependências, o lock e as versões realmente
   instaladas.
2. Confira o código do servidor MCP, o stub de tool e o teste de MCP do kit.
3. Consulte tipos e implementação do SDK instalado para assinaturas e erros.
4. Use a especificação para o contrato do protocolo e os guias oficiais para
   capacidades adicionais. Não misture exemplos de outra versão principal.

Uma faixa de versão no manifesto permite atualizações; não garante a versão
resolvida. Uma versão do SDK também não equivale à data da versão negociada
do protocolo. Não force a data da especificação no handshake por copiar um
exemplo.

## Fontes oficiais

| Fonte | Consulta |
| --- | --- |
| [Tools](https://modelcontextprotocol.io/specification/2025-11-25/server/tools) | Entrada, saída estruturada e anotações |
| [Resources](https://modelcontextprotocol.io/specification/2025-11-25/server/resources) | URIs, templates e descoberta |
| [Prompts](https://modelcontextprotocol.io/specification/2025-11-25/server/prompts) | Argumentos e mensagens |
| [Transports](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) | Stdio e Streamable HTTP |
| [Cancellation](https://modelcontextprotocol.io/specification/2025-11-25/basic/utilities/cancellation) | Cancelamento de requisições |
| [Progress](https://modelcontextprotocol.io/specification/2025-11-25/basic/utilities/progress) | Tokens e notificações de progresso |

O repositório do SDK de cada linguagem, com releases e migrações, está no
guide da linguagem.

As cópias em `mcp-spec/` e na pasta do SDK de cada linguagem são material de
terceiros preservado. Não edite esses arquivos para corrigir instruções
próprias do Termfy. Registre adaptações nas referências locais e preserve
licença e marcador `.terceiros`.

## Recursos que exigem integração específica

Sampling, elicitation, subscriptions, completion, Tasks e transporte HTTP
não estão implementados pelas receitas desta biblioteca. Confira suporte
negociado, API instalada e comportamento do cliente antes de adotá-los.
Não anuncie capacidades que o servidor não atende.

Use `termfy-mcp-client` para configuração dos hosts, `termfy-api` para HTTP
de domínio, `termfy-config` para cofre e `termfy-test` para cobertura conjunta
de CLI, TUI e MCP. As verificações desta ampliação estão nas receitas de cada
linguagem, listadas no guide.
