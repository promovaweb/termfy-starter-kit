# Testes do client

O teste de cada serviço fala com um servidor HTTP local real, em loopback e
porta 0. Não substitua o client HTTP por um mock que esconda headers,
serialização, abort e leitura da resposta. Nenhum teste depende da API real
ou do cofre da pessoa. O servidor de teste, o isolamento e o arquivo de
teste de cada linguagem estão em `references/<stack>/`, a partir do
`guide.md`.

## Servidor controlado

O servidor de teste registra método, path com query e corpo de cada
chamada, recusa com 401 o que chega sem o token de teste e permite simular
falhas seguidas e atraso de resposta. Ele devolve a forma JSON do exemplo de
client; adapte-a ao contrato real. Adicione respostas controladas para 429,
paginação, 204, JSON inválido, corpos longos e conteúdo sensível fictício.
Para falha de conexão, encerre o servidor antes de chamar o client e confira
o limite de tentativas.

## Isolar configuração e credenciais

Antes de qualquer acesso ao cofre, aponte a pasta do binário para uma pasta
temporária, remova a master key herdada, grave `shop.token` com um valor de
teste e aponte `shop.baseUrl` para o servidor local. Ao fim, pare o
servidor, remova a pasta temporária e restaure as variáveis. Não rode em
paralelo testes que mudam essas variáveis globais. Passe o ambiente isolado
a subprocessos; não deixe a CLI herdar a pasta pessoal.

## Casos que precisam passar

| Caso | Comprovação |
| --- | --- |
| sucesso | função do client devolve dados tipados e envia query, método e payload corretos |
| token ausente | código 4 e nenhuma request recebida |
| URL inválida | código 3 e nenhuma request recebida |
| 503 seguido de sucesso | número exato de chamadas e dados finais corretos |
| falha de rede persistente | tentativas limitadas e código 5 |
| timeout | chamada encerra dentro de margem curta e respeita o orçamento total |
| 401, 403 ou 404 | uma chamada, código 5 e `details.status` correto |
| 429 | espera respeita header válido e termina ao exceder o orçamento |
| POST sem idempotência | nenhuma repetição, mesmo após 503 ou timeout |
| paginação | cursor correto e parada ao terminar, repetir cursor ou atingir o teto |
| resposta inválida | código 5, sem esconder erro como lista vazia |
| corpo com segredo fictício | token e campos sensíveis ausentes de mensagem e `details` |
| corpo longo | leitura limitada e resumo dentro do teto |

Nas asserções, confira o erro de aplicação pelo código e pelos `details`,
não apenas o texto. Capture o erro da chamada real ao client; um teste que
chama só o dublê não confere a integração.
