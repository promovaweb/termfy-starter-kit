# Padrões por modo

Cada padrão é um exemplo independente para um arquivo da área na pasta de
testes, com imports relativos a essa pasta. Integre-o aos testes existentes
sem duplicar imports ou hooks. Execute a partir da raiz do starter kit. Os
exemplos usam dados locais e não acessam rede. O código copiável de cada
linguagem está em `references/<stack>/patterns.md`, com os mesmos títulos.

## CLI em subprocesso

Modelo do teste de CLI do kit. O ambiente é passado apenas ao subprocesso,
com a variável `<BIN>_HOME` apontando para uma pasta temporária, sem fixar o
nome do produto. Para testar `--stdin`, envie um valor de teste pelo stdin
do subprocesso.

Confira o code de cada subprocesso. Em falha de domínio, valide o code
esperado e o envelope de erro, além da ausência de valores sensíveis.

## MCP via stdio

Modelo do teste de MCP do kit. A conexão é local e a tool `about` não faz
requisições externas. Não use servidores públicos para validar o protocolo.

Para conferir diagnósticos, capture o stderr do servidor e consuma o stream
durante as chamadas. Uma tool de rede precisa de um transporte de aplicação
falso ou servidor local controlado, mantendo o SDK MCP real neste teste.

## TUI por frame

Modelo do teste de TUI do kit. A montagem da TUI termina só quando o
renderer é destruído; não espere por ela antes de interagir. Adapte as
teclas à screen declarada no registro de telas. Para seleção e rolagem de
`listPanel`, consulte o teste de lista do kit.

## TUI nas três faixas de largura

Capture um frame por faixa. O shell remonta a screen ao mudar de faixa, então
cada tamanho recebe uma montagem própria no teste.

Um tamanho abaixo de 60×16, como 50×14, mostra "terminal too small" no lugar
da tela. Adapte `initialTab` e os textos ao recurso da spec.

## Diálogo com confirmação e validação

O kit expõe um stub de tela, com `confirm`, `prompt` e `choose`
configuráveis. Confira os nomes exportados no arquivo antes de escrever. A
assertion fica no efeito do domínio, não no diálogo.

Para `prompt`, devolva um valor recusado por `validate`, confira que o
diálogo continua aberto e devolva um valor válido na chamada seguinte. Para
`secret`, capture o frame do diálogo aberto e confira a ausência do valor.

## Paleta de comandos e clique na tabela

Abra a paleta com a tecla global, busque pelo texto de `description` e
confirme. Confira a assinatura do simulador de teclado na versão instalada
da biblioteca de TUI antes de fixar o modificador.

Para o clique na linha de `table`, localize o texto da linha no frame e
clique na posição dele, como no teste de mouse do kit. Confira que o
primeiro clique seleciona, o segundo ativa e o clique no cabeçalho ordena.

## Configuração em pasta temporária

Modelo do teste de configuração do kit. Restaure o ambiente anterior,
inclusive quando a máquina da pessoa já tiver uma master key configurada.
