---
name: termfy-web
description: Cria e revisa páginas do modo web do binário Termfy, com dados vindos das mesmas funções do CLI e do MCP, estados completos, permissões da API, testes HTTP e conferência no navegador.
---

# Construir páginas do modo web

Use esta skill para dar a uma funcionalidade a sua página no app web embutido,
ou para revisar uma página existente. O login, o OAuth, os tokens de API, o
menu e as telas prontas (Overview, Tools, API console, Settings, Credentials,
Docs) já vêm no kit e não são refeitos aqui.

## Regra dos quatro modos

Toda funcionalidade nova chega aos quatro modos do binário: CLI, TUI, MCP e
web. Na web, ela aparece de duas formas:

1. **Pela tela Tools, sem código.** Toda tool MCP registrada ganha ali um
   formulário e uma rota na API.
2. **Por uma página própria**, que é o padrão quando a pessoa vai consultar
   uma coleção, acompanhar um estado, comparar valores ou seguir mais de um
   passo.

A web é livre: quem cria o binário decide quais páginas quer, como elas são e
o que mais o app faz. Proponha a página própria nos casos acima, pergunte só
quando o pedido não deixar claro e siga a escolha. Registre em `### Web` da
Surface a página combinada ou que a tela Tools basta.

## Linguagem do projeto

Leia `stack` em `termfy.toml`, na raiz do projeto. Sem esse arquivo,
`go.mod` indica Go e `package.json` indica Bun; com os dois presentes,
pergunte à pessoa. Abra `references/<stack>/guide.md` antes de editar: ele
traz os caminhos, as APIs e os comandos daquela linguagem. Se a pasta não
existir nesta skill, avise que a linguagem ainda não é atendida e pare.

## Leia antes

1. `AGENTS.md`, `CLISPEC.md` e `docs/web.md` do projeto.
2. A spec aberta em `specs/` (status `in_progress`): a página em `### Web` da
   Surface, o Behavior e os itens `#termfy-web` de Tasks e Tests. Se faltar a
   descrição, use `termfy-spec`.
3. Os arquivos do app, da API e dos componentes listados no guide.
4. [Padrões de página](references/page-patterns.md) antes de escolher a
   composição e [a checklist](references/checklist.md) antes de entregar.

## Regras

1. **Uma só lógica.** A página mostra o resultado das mesmas funções que o
   CLI, a TUI e o MCP usam. Regra de negócio, chamada HTTP a serviço externo
   e leitura de banco não entram no código do navegador.
2. **Comece pela tool.** Se uma tool MCP já devolve ou altera o que a página
   precisa, chame essa tool pela API. Crie uma rota nova somente quando a
   tool não atender: entrada de segredo, envio ou download de arquivo,
   resposta que junta várias consultas.
3. **Permissão no servidor.** Toda rota nova exige um scope: `read` para
   consultar, `write` para alterar dados e `admin` para configuração,
   credenciais e acesso. Esconder um botão não protege a operação. Escrita
   pela sessão do navegador confere a origem do pedido.
4. **Segredo não chega ao navegador.** Mostre o nome e o valor mascarado. A
   única exceção é o segredo que a pessoa acabou de criar, exibido uma vez.
5. **Entrada validada no servidor**, com a mensagem do erro ligada ao campo.
   Texto vindo de serviço externo é exibido como texto, nunca como HTML.
6. **Cinco estados com texto próprio:** carregando, vazio, erro com ação de
   tentar de novo, pronto e enviando. O vazio diz o que fazer em seguida.
7. **Use os componentes e os tokens do kit.** Nenhuma cor literal, nenhuma
   outra biblioteca de interface e nenhum recurso carregado de outro
   servidor: a política de segurança da página recusa.
8. **Layout fluido.** A página funciona de 360 px a telas largas, sem rolagem
   horizontal. Tabela larga rola dentro do próprio quadro ou vira lista. Toda
   grade começa com uma coluna (`grid-cols-1`) antes das variantes `sm:` e
   `lg:`: sem ela, um texto longo alarga a coluna e a página corta o resto.
9. **Teclado e leitor de tela.** Todo controle tem nome acessível e foco
   visível; diálogo prende o foco, fecha com `Esc` e o devolve.
10. **Ação que apaga ou altera em massa pede confirmação**, com o nome do
    item no texto. O resultado aparece num aviso curto.
11. **Movimento curto**, só na entrada e na mudança de estado, desligado
    quando o sistema pede movimento reduzido.
12. **Endereço próprio.** A página tem rota estável, entra no menu com ícone
    e rótulo e abre direto pelo endereço, inclusive após o login.

## Passos

1. Confira o Git e a spec. Escolha o padrão da página e liste a origem de
   cada dado: qual tool ou rota, com qual scope.
2. Se precisar de rota nova, escreva o contrato de tipos, a validação, o
   scope e a descrição no OpenAPI. Teste a rota antes de escrever a página.
3. Escreva a página num arquivo próprio, registre a rota e o item de menu.
4. Trate os cinco estados e as ações, com confirmação onde couber.
5. Teste por HTTP: sem login, com scope insuficiente, entrada inválida,
   sucesso e, para escrita, origem diferente recusada.
6. Abra no navegador, com pasta de dados temporária, em 360, 768 e 1280 px,
   nos temas claro e escuro. Percorra a página só com o teclado e confira
   que o console não tem erros.
7. Rode o build e confira a página pelo binário compilado: é ele que a
   pessoa usa, e o app vai embutido nele.
8. Atualize `docs/web.md` e rode a validação completa.

## Itens da spec

Marque `[x]` nos itens `#termfy-web` implementados e testados, editando o
arquivo em `specs/`. A página nova fica só na Surface da spec enquanto ela
está aberta; ao fechar, `termfy-spec` leva a linha para `### Web` do
`CLISPEC.md`. Se o comportamento combinado mudar, use `termfy-spec` e
registre em `## Notes`.

## Marcos e saída

Origem dos dados definida; rota testada, quando houver; página registrada;
estados e ações prontos; conferência no navegador feita; build e validação
aprovados. Entregue o endereço da página, os arquivos alterados, os scopes,
os estados cobertos e as capturas nas três larguras. Separe o que foi testado
por HTTP do que foi conferido no navegador.

## Compatibilidade

A versão mínima do kit e os caminhos de cada linguagem estão em
`references/<stack>/guide.md`. Projeto criado antes do modo web não tem as
pastas citadas: avise a pessoa em vez de montar um servidor à parte.
