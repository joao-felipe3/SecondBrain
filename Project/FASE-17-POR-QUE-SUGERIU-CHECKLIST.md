# Fase 17: painel "Por que o app sugeriu isso?" (item 9)

Um painel com as 27 sugestões do app: por que cada uma aparece, em uma ou duas frases, e uma caixa para desligar só ela. A
mudança vale na hora, sem o botão Salvar.

Abre por **Configurações → Avisos → Ver por que o app sugere cada coisa e desligar**, ou pelo link "Por que isto?" nos
cartões, que leva direto à sugestão. No "Próximo passo" e no desvio de tempo, o painel também mostra os fatos daquela vez.

Testado em 23/12/2026 no Chrome (1440 e 390 px de largura), com um banco em memória. **Não** foi testado num celular de verdade
nem com o Guardião instalado.

## O que dá para desligar

| Grupo                    | Já tinham chave própria                                          | Ganharam agora                                                                                                                                                               |
| ------------------------ | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Avisos                   | Prazo, voltar ao foco, encerrar o dia, vital crítico, ruído      | Revisão semanal, tarefa em risco, desvio de tempo, cota do Guardião em 80%                                                                                                   |
| Sugestões nas telas      | Marco de recomeço                                                | Próximo passo, etiquetas Decompor e Batch, técnicas, tarefa vaga, ajuda para começar, gasto previsto, outra âncora, semana leve, vitórias pequenas, ideia de regra da semana |
| O que o app escolhe      | Modo do dia, lista Hoje curta                                    | Tarefas sugeridas para amanhã                                                                                                                                                |
| Intervenções e perguntas | Pausa no foco longo, esforço e qualidade, conversa ao fim do dia | Retomada depois de distrações                                                                                                                                                |

As que já tinham chave usam a mesma das Configurações: mudar num lugar muda no outro.

## O que fica de fora

- As regras Se-Então que a pessoa escreveu continuam valendo e se desligam na Torre de Vigília.
- O que a IA sugere só aparece quando a pessoa pede.
- Os avisos do navegador e do Guardião não têm o link; a explicação deles está no painel.
- Alertas criados antes de desligar continuam na aba Alertas.

## QA

- [ ] No mural, abrir o Guia Cognitivo e tocar em "Por que isto?": o painel abre no "Próximo passo"
- [ ] Desligar "Próximo passo" e "Etiquetas Decompor e Batch": os dois somem do mural; ligar de novo traz de volta
- [ ] Desligar algo no painel, salvar as Configurações e recarregar: continua desligado
- [ ] Com a Vigília ligada, desligar "Retomada depois de distrações" pelo cartão: ele some, e a sua própria regra continua avisando
- [ ] No celular, ler e marcar as caixas sem precisar arrastar para os lados
