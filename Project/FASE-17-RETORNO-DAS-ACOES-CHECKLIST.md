# Fase 17: retorno das ações (item 4)

O app avisa quando algo dá errado e confirma, em um instante, quando dá certo. Sem tela nova, sem som ao passar o mouse e sem
aviso de "salvo com sucesso".

Testado em 23/12/2026 no Chrome, com um banco em memória e o servidor recusando de propósito. **Não** foi testado num celular de
verdade: a vibração só foi conferida até o pedido que o app faz ao navegador.

## O que mudou

| Ação                                   | Antes                                        | Agora                                              |
| -------------------------------------- | -------------------------------------------- | -------------------------------------------------- |
| Salvar ou criar um contrato            | Fechava e tocava a pena mesmo quando falhava | Se falhar, avisa e a folha fica aberta com o texto |
| Excluir                                | O papel rasgava mesmo quando falhava         | Só rasga quando a tarefa saiu; se falhar, avisa    |
| Marcar um passo                        | A marca ficava na folha mesmo quando falhava | A pena risca; se falhar, a marca volta e avisa     |
| Estimativa, checklist, hábito, Ajustes | A falha não aparecia                         | Avisa                                              |
| Concluir no mural                      | Carimbo e o painel com 🎉                    | O selo de cera bate no painel                      |
| Concluir pelo Foco                     | O sino do fim do foco e o painel com 🎉      | Também o carimbo e o selo                          |
| Concluir um hábito                     | Só um aviso                                  | Aviso e carimbo                                    |
| Começar um foco                        | Nada                                         | A ampulheta vira (som)                             |

## Som, selo e vibração

- **🔊 (salas e Mais, no celular)**: silencia todos os sons do app e é lembrado neste aparelho.
- **Sinos do foco e da pausa** (Ajustes → Avisos): era "Habilitar som". Só liga os sinos do relógio, como já fazia.
- **Selo de cera ao concluir missões** (Ajustes → Arquitetura cognitiva): era "Micro-celebração ao concluir tarefas", que não fazia
  nada desde a Fase 12. Vale para o mural, o Foco e a Agenda. Desligado, o painel volta a mostrar 🎉.
- **Vibração** (Mais, no celular): um toque ao concluir e dois no fim do foco. Vale por aparelho. O iPhone não oferece vibração a
  sites, e o Android ignora com a tela apagada ou o app em segundo plano.

O aviso "Missão Cumprida!" da Fase 12, que nunca foi ligado a uma tela, saiu do código. O bônus surpresa de XP continua igual: quem
o decide é o servidor.

## A folha edita um rascunho

O cartão do mural só muda quando o servidor aceita. Fechar sem salvar descarta o que foi escrito, sem perguntar. Ir a outra tarefa
pela própria folha e voltar mantém o texto.

## QA

- [ ] Desligar a internet, editar um contrato e salvar: aparece o aviso e o texto continua na folha
- [ ] Ligar a internet e salvar de novo: a folha fecha e a pena risca
- [ ] Mudar o título de um contrato e fechar sem salvar: o cartão continua com o título antigo
- [ ] Concluir uma missão no mural e outra pelo Foco: o selo bate e o carimbo toca
- [ ] Concluir uma missão na Agenda: continua como antes
- [ ] Silenciar no 🔊 e recarregar a página: continua silenciado
- [ ] Começar um foco: a ampulheta vira, num volume que não incomoda
- [ ] Marcar um passo do checklist: a pena risca, num volume que não incomoda
- [ ] Desligar o selo nos Ajustes: o painel volta a mostrar 🎉
- [ ] No Android: sentir a vibração ao concluir e no fim do foco, e desligar em Mais
