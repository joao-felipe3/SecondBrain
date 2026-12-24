# Fase 17B: organização pessoal

Itens da Fase 17B de [REQUISITOS.md](REQUISITOS.md).

## Feito

- **2, captura com data e projeto.** "Virar Tarefa", na Caixa de Descarga, abre um formulário com o prazo (amanhã) e o projeto
  (Cotidiano) já preenchidos: basta confirmar, ou trocar antes. Só aparecem projetos abertos. Tarefa sem prazo é o item 5.
- **4, desfazer.** O aviso traz "Desfazer" por alguns segundos, acima de qualquer painel.
  - **Concluir (6 s):** a tarefa aparece concluída na hora, e o servidor só fica sabendo quando o aviso sai. Concluir rende XP,
    cria a próxima ocorrência do hábito, derrota o monstro e soma horas no projeto, e nada disso tem volta. Por isso o XP chega uns
    segundos depois. Mexer no painel de conclusão, fechar o dia, trocar de aba ou fechar a página confirma na hora.
  - **Apagar (8 s):** traz a tarefa de volta da lixeira.
  - **Arquivar (8 s):** vale para "Encerrar o dia", o recomeço e a Estante. No recomeço, desfazer só traz as arquivadas de volta;
    as tarefas em foco continuam como ficaram.
  - **Pensamento da Descarga (8 s):** também dá para desfazer, embora não tenha lixeira.
  - Projeto apagado continua sem volta, porque a lixeira só guarda tarefas.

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
