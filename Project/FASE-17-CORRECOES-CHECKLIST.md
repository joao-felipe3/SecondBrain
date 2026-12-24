# Fase 17: correções antes da nuvem

Itens 42 a 47 de [REQUISITOS.md](REQUISITOS.md).

## Feito

- **46, guardadas e arquivadas fora do caminho.** Não aparecem no mural, no calendário, na busca, no Saguão, na lista de tarefas
  do Pomodoro nem no plano do dia. O Golem usa a mesma regra da vida (`tasks-on-board.ts`): não cobra tarefa guardada, arquivada,
  pausada ou de projeto encerrado. Antes, uma arquivada vencida tirava Sanidade todo dia. O hábito pausado continua no mural,
  com o botão de retomar.
- **44, controles sem efeito.** Saíram da tela "Lembrar em", "Notificar X minutos antes do prazo", "Visualização padrão de
  tarefas" e a aba "Histórico". O que já estava gravado não foi apagado.
- **47, textos que confundem.** A ficha do contrato no computador está em português, com as palavras da ficha do celular. A nota da
  Caixa de Descarga aparece como "Sua nota" e não conta mais como a conversa da semana com o Mestre.

## Falta

- [ ] 43, lixeira e arquivadas. **Até ele ficar pronto, nenhuma tela lista as tarefas arquivadas.** As guardadas voltam pela Estante,
      na Revisão da semana.
- [ ] 42, plano do dia igual em todo aparelho.
- [ ] 45, push que dá para conferir.

## QA

- [ ] Guardar uma tarefa no "Encerrar o dia": ela some do mural, do calendário e da busca
- [ ] Trazer a tarefa de volta na Revisão da semana, em Estante: ela reaparece no mural na hora
- [ ] Abrir, criar e salvar um contrato no computador: tudo em português
- [ ] Virar nota um item da Caixa de Descarga: aparece no Diário como "Sua nota"
- [ ] Configurações: os dois controles sem efeito não aparecem mais
