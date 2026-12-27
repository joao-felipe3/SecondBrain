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
- **43, lixeira e arquivadas.** Apagar move a tarefa para a coleção `task_trash`, com as dependências dela; o Mongo limpa o que
  passou de 30 dias. A lista "Arquivadas e lixeira" abre pelos filtros do mural e pela Estante, e "Restaurar" traz a tarefa com
  o mesmo id. Vale também para tarefas apagadas com o projeto ou ao regenerar uma onda. O projeto em si não vai para a lixeira:
  sem ele, a tarefa volta sem projeto. O que foi apagado antes desta versão não tem volta.
- **42, plano do dia igual em todo aparelho.** A distribuição nas janelas fica em `day_layouts`; peso, exercício e energia,
  em `wellbeing_entries`. O navegador mantém uma cópia, para abrir na hora e funcionar sem internet, e a tela aberta em outro
  aparelho muda sozinha. O que já existia só no navegador sobe na primeira abertura. Se dois aparelhos mexerem no mesmo dia,
  vale a última gravação. A energia foi junto porque é o mesmo registro. Peso e exercício são dados de saúde: nenhuma outra
  parte do servidor os lê, e eles não vão para a IA. "Apagar registros" apaga em todos os aparelhos.
- **45, push que dá para conferir.** `npm run push:keys`, no `Backend`, cria as chaves e grava no `.env` sem mostrar a privada.
  Em Configurações, Avisos, a tela diz se **este aparelho** recebe os avisos, por que a ativação falhou e o que fazer. "Enviar
  teste" manda um aviso só para ele e confirma a chegada, mesmo no horário de silêncio. A inscrição é por aparelho: cada um é
  ativado uma vez. No celular, só depois da hospedagem, por causa do https.

## QA

- [ ] Guardar uma tarefa no "Encerrar o dia": ela some do mural, do calendário e da busca
- [ ] Trazer a tarefa de volta na Revisão da semana, em Estante: ela reaparece no mural na hora
- [ ] Abrir, criar e salvar um contrato no computador: tudo em português
- [ ] Virar nota um item da Caixa de Descarga: aparece no Diário como "Sua nota"
- [ ] Excluir uma tarefa, abrir "Arquivadas e lixeira" no fim dos filtros do mural e restaurar: ela volta como estava
- [ ] Arquivar uma tarefa e restaurar pela mesma lista
- [ ] A mesma lista no celular
- [ ] Distribuir o dia no computador e abrir no celular: as tarefas estão nas mesmas janelas
- [ ] Registrar peso ou exercício em um aparelho e ver no outro
- [x] Rodar `npm run push:keys` no `Backend`, reiniciar, ligar os avisos em Configurações, Jogo, e tocar em "Enviar teste"
- [x] Depois da hospedagem: o mesmo teste no celular (chegou em 26/12/2026)
- [ ] Configurações: os dois controles sem efeito não aparecem mais
