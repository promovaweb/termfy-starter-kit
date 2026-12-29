# Checklist da página web

## Dados e segurança

- [ ] A página usa as mesmas funções do CLI, da TUI e do MCP
- [ ] Nenhuma rota nova repete o que uma tool já faz
- [ ] Rota nova tem scope, validação, tipo de resposta e linha no OpenAPI
- [ ] Sem login responde 401; scope insuficiente responde 403
- [ ] Escrita com origem diferente é recusada
- [ ] Nenhum segredo na resposta, no HTML, no endereço ou no console

## Interface

- [ ] Carregando, vazio, erro, pronto e enviando têm texto próprio
- [ ] Erro oferece tentar de novo e não apaga o que foi digitado
- [ ] Sem rolagem horizontal em 360, 768 e 1280 px
- [ ] Legível nos temas claro e escuro
- [ ] Percurso completo só com teclado, com foco visível
- [ ] Movimento desligado quando o sistema pede
- [ ] A rota abre direto pelo endereço e depois do login
- [ ] O item do menu tem ícone, rótulo e estado ativo

## Entrega

- [ ] Testes HTTP passam
- [ ] Página conferida pelo binário compilado, sem erros no console
- [ ] `docs/web.md` descreve a página
- [ ] Itens `#termfy-web` da spec marcados e validação completa aprovada
