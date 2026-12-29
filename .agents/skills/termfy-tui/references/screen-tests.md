# Testes de tela

Separe testes de transformação e estado, compilação das receitas e testes
do renderer. Uma camada aprovada não substitui as outras.

## Renderer de teste

A biblioteca de TUI oferece um renderer de teste que renderiza em memória,
mas ainda depende do suporte nativo do runtime. Confira a versão instalada
antes de usar os métodos. O código de montagem, captura de frame e saída
de cada linguagem está em `references/<stack>/screen-tests.md`.

Isole a pasta de dados com a variável `<BIN>_HOME` do produto antes de
montar. Crie uma pasta temporária, restaure a variável anterior e remova a
pasta ao fim, mesmo em falha. Nunca repurpose `HOME`. Libere o renderer de
teste mesmo quando uma asserção falhar. O término da TUI montada acompanha o
encerramento do renderer; não substitui o encerramento completo oferecido
pelo test harness.

## Matriz de comportamento

| Cenário | O que conferir |
| --- | --- |
| Montagem | Títulos, conteúdo inicial e teclas visíveis |
| Navegação | Dígitos, próxima aba, ajuda e saída no host real |
| Lista | Primeira e última opção, rolagem, seleção e lista vazia |
| Formulário | Foco, validação, confirmação e letras reservadas pelo host |
| Consulta | Carregando, resposta vazia, erro, nova tentativa e resposta antiga |
| Ciclo de vida | Sair da aba, voltar e encerrar durante uma consulta |
| Dimensões | 80×24, 110×30, 160×40 e apresentação compacta em 40×12 |
| Tema | paletas claras e escuras do terminal, incluindo seleção e mensagens de estado |
| Gráfico | Escala, rótulos, unidade, zeros, largura total e atualização |

Use o simulador de entrada para eventos reais e o redimensionamento do
renderer de teste para mudança de tamanho. Quando houver processamento
assíncrono, prefira esperar por uma condição observável no frame a uma
espera de duração fixa. Não compare só o título: confira também o efeito da
tecla e o estado final.

## Receitas desta biblioteca

As receitas de cada linguagem são conferidas por um comando do Hub descrito
no guide. Relate separadamente geração de texto, checagem de tipos e frame
integrado. Veja o [diagnóstico](troubleshooting.md).
