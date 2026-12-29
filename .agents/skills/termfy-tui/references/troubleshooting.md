# Diagnóstico de TUI

Use com `termfy-tui`, as fontes da biblioteca de TUI indicadas no guide da
linguagem e a matriz de [testes](screen-tests.md). Reproduza com o menor exemplo que
preserve o comportamento antes de alterar componentes compartilhados.

| Sintoma | O que conferir | Correção a ensaiar |
| --- | --- | --- |
| Aba não aparece | Registro, id e ordem de `screens` | Registrar a instância e testar abertura direta |
| Legenda aparece, tecla não funciona | `keys` não registra handler | Declarar a ação em `actions`, com `run` |
| Ícone aparece como quadrado | fonte do terminal sem Nerd Font | usar `tui.icons` em `unicode` ou instalar uma Nerd Font |
| Mouse impede selecionar texto | mouse da TUI ligado | usar `Shift` e arraste, ou `tui.mouse false` |
| Digitar `q` fecha a TUI | Campo e handler global compartilham entrada | Integrar modo de edição e foco no host |
| Modificador não chega | `onKey` recebe só o nome | Transportar o evento de tecla no contrato, com testes |
| Cabeçalho desaparece com lista longa | Crescimento e shrink do viewport | Preservar altura do cabeçalho e limitar a caixa com rolagem |
| Item ativo fica fora da janela | Seleção e rolagem não acompanham | Usar a rolagem até o filho da biblioteca ou o helper existente |
| Resposta antiga substitui resultado novo | Consultas concorrentes | Cancelar e comparar geração |
| Processo continua após fechar | Timers ou serviços da aplicação | Cleanup em troca de aba e `destroy` |
| Evento executa duas vezes | Listener instalado a cada entrada | Remover listener anterior ou instalar uma vez |
| Frame contém valores da máquina | Configuração global usada no teste | Isolar diretório de configuração e restaurar ambiente |
| Texto alinha mal com acentos ou CJK | Comprimento de string tratado como células | Usar medição apropriada do terminal e testar caracteres |
| Falha de biblioteca nativa | Runtime, plataforma e pacote nativo | Conferir suporte e instalação, sem mascarar o erro |

## Biblioteca nativa e execução local

A importação e os tipos não demonstram que a biblioteca nativa foi
inicializada. Relate uma falha de inicialização como limitação de execução;
não substitua o renderer por um mock e apresente o resultado como captura
real. Execute os testes de frame num ambiente compatível com as instruções
do projeto. O ensaio registrado de cada linguagem está no guide.

## Relatório útil

Inclua versão exata da biblioteca de TUI, runtime, sistema, dimensões, tema, ação que
reproduz o problema, resultado esperado, frame observado e stack trace sem
credenciais. Separe falha de serviço externo, erro de lógica e problema do
renderer. Depois da correção, repita o ensaio original e o de encerramento.
