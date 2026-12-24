# Fase 17B: organização pessoal

Itens da Fase 17B de [REQUISITOS.md](REQUISITOS.md).

## Feito

- **2, captura com data e projeto.** "Virar Tarefa", na Caixa de Descarga, abre um formulário com o prazo (amanhã) e o projeto
  (Cotidiano) já preenchidos: basta confirmar, ou trocar antes. Só aparecem projetos abertos. Também dá para deixar sem
  prazo.
- **4, desfazer.** O aviso traz "Desfazer" por alguns segundos, acima de qualquer painel.
  - **Concluir (6 s):** a tarefa aparece concluída na hora, e o servidor só fica sabendo quando o aviso sai. Concluir rende XP,
    cria a próxima ocorrência do hábito, derrota o monstro e soma horas no projeto, e nada disso tem volta. Por isso o XP chega uns
    segundos depois. Mexer no painel de conclusão, fechar o dia, trocar de aba ou fechar a página confirma na hora.
  - **Apagar (8 s):** traz a tarefa de volta da lixeira.
  - **Arquivar (8 s):** vale para "Encerrar o dia", o recomeço e a Estante. No recomeço, desfazer só traz as arquivadas de volta;
    as tarefas em foco continuam como ficaram.
  - **Pensamento da Descarga (8 s):** também dá para desfazer, embora não tenha lixeira.
  - Projeto apagado continua sem volta, porque a lixeira só guarda tarefas.
- **5, tarefa sem prazo.** O prazo deixou de ser obrigatório na ficha: contrato novo sem data nasce sem prazo (antes virava hoje).
  Dá para tirar o prazo de uma tarefa que já tem. As sem prazo ficam no fim das listas e continuam na etapa "Sem prazo" da Revisão da
  semana. Hábito ainda precisa de data.
- **5, repetição comum.** O campo "Repetição" da ficha oferece "Todo ano" e "Dias depois de concluir". Ao concluir, nasce uma cópia
  com a próxima data, os passos desmarcados e o mesmo projeto, e um aviso diz quando ela volta. Não há sequência, lembrete nem
  "Pular", e ela não entra no painel de hábitos.
  - **Todo ano:** conta da data do contrato, mesmo que ele seja concluído atrasado ou adiado. Tarefa sem prazo conta do dia em que foi
    concluída. 29 de fevereiro cai em 28 nos anos comuns.
  - Para parar de repetir, escolha "Não repete" antes de concluir, ou apague a próxima.
  - A próxima aparece no mural na hora, com a data dela, mesmo que falte um ano. Esconder até perto do dia é uma decisão em aberto.

## QA

- [ ] Capturar um pensamento, tocar em "Virar Tarefa" e confirmar direto: a tarefa nasce para amanhã, no Cotidiano
- [ ] O mesmo, com outro prazo e outro projeto
- [ ] Concluir no mural e desfazer: o painel fecha, a tarefa volta à coluna e não entra XP
- [ ] Concluir e não desfazer: o XP chega em alguns segundos
- [ ] Marcar um hábito como feito e desfazer: não aparece a ocorrência de amanhã
- [ ] Concluir no foco e pelo calendário, e desfazer
- [ ] Excluir uma tarefa e desfazer: ela volta como estava
- [ ] Arquivar pela Estante, na Revisão da semana, e desfazer
- [ ] No celular: concluir, trocar de app antes de 6 s e voltar: a tarefa está concluída
- [ ] Criar um contrato sem prazo, e tirar o prazo de outro: os dois mostram "Sem prazo" e ficam no fim da lista
- [ ] Capturar um pensamento e tocar em "Deixar sem prazo" antes de criar
- [ ] Contrato que volta 30 dias depois de concluir: concluir e conferir a data do próximo e os passos desmarcados
- [ ] Contrato de todo ano: concluir e conferir a data do ano que vem
- [ ] Trocar para "Não repete" e concluir: nada volta
- [ ] As mesmas opções no celular
