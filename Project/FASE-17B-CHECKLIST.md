# Fase 17B: organização pessoal

Itens da Fase 17B de [REQUISITOS.md](REQUISITOS.md).

## Feito

- **1, lembrete com hora.** "Me lembrar num dia e hora", na ficha da tarefa, é separado do prazo. No hábito, o campo "Lembrete" da
  repetição passou a aceitar hora e minuto, e o aviso sai no dia de cada ocorrência.
  - O servidor avisa uma vez só. Se estava desligado na hora, avisa ao voltar e diz de
    quando era ("Lembrete atrasado · era às 14:00"). O do hábito com mais de um dia de atraso não sai mais.
  - "Concluir" e "Adiar 1 h" no próprio aviso, com uma chave que vale uma vez, só para aquela tarefa e por 7 dias. Tocar no aviso
    abre a tarefa, com os mesmos dois botões.
  - Com o app aberto em um aparelho sem Web Push, o aviso sai em pergaminho, também com os dois botões, e some se a tarefa for
    respondida em outro lugar.
  - Mudar a hora, tirar, concluir, apagar, guardar ou arquivar cancela. Quem está "Aguardando" continua avisando.
  - Toca também no horário de silêncio, e a ficha diz isso ao marcar. "Silenciar notificações" cala tudo, e a ficha também diz.
  - No modo privado, o aviso diz só "Você marcou um lembrete.".
  - Em uma repetição comum, a próxima leva o lembrete à mesma distância do prazo.
  - **Limite:** até a hospedagem, só chega com o Backend ligado. No celular, só depois do https.
- **Penalidades leves desligadas por padrão** (decisão 3, no lugar da de 04/12/2026). Conta que já tem a escolha salva continua como
  está: para desligar, desmarque em Configurações. Sem elas, o
  alerta de prazo com o app fechado, que faz parte da ameaça, também não sai: quem quer ser avisado marca um lembrete.
- **2, captura com data e projeto.** "Virar Tarefa", na Caixa de Descarga, abre um formulário com o prazo (amanhã) e o projeto
  (Cotidiano) já preenchidos: basta confirmar, ou trocar antes. Só aparecem projetos abertos. Também dá para deixar sem
  prazo.
- **4, desfazer.** O aviso traz "Desfazer" por alguns segundos, acima de qualquer painel.
  - **Concluir (6 s):** a tarefa aparece concluída na hora, e o servidor só fica sabendo quando o aviso sai. Concluir rende XP,
    cria a próxima ocorrência do hábito, derrota o monstro e soma horas no projeto, e nada disso tem volta. Por isso o XP chega uns
    segundos depois. Mexer no painel de conclusão, fechar o dia, trocar de aba ou fechar a página confirma na hora.
  - **Apagar (8 s):** traz a tarefa de volta da lixeira.
  - **Guardar em "Um dia" (8 s):** vale para o recomeço. Desfazer só traz as guardadas de volta; as tarefas em foco continuam
    como ficaram.
  - **Pensamento da Descarga (8 s):** também dá para desfazer, embora não tenha lixeira.
  - Projeto apagado continua sem volta, porque a lixeira só guarda tarefas.
- **5, tarefa sem prazo.** O prazo deixou de ser obrigatório na ficha: contrato novo sem data nasce sem prazo (antes virava hoje).
  Dá para tirar o prazo de uma tarefa que já tem. As sem prazo ficam no fim das listas e continuam na etapa "Sem prazo" da Revisão da
  semana. Hábito ainda precisa de data.
- **5, repetição comum.** O campo "Repetição" da ficha oferece "Todo ano" e "Dias depois de concluir". Ao concluir, nasce uma cópia
  com a próxima data, os passos desmarcados e o mesmo projeto, e um aviso diz quando ela volta. Não há sequência nem
  "Pular", e ela não entra no painel de hábitos.
  - **Todo ano:** conta da data do contrato, mesmo que ele seja concluído atrasado ou adiado. Tarefa sem prazo conta do dia em que foi
    concluída. 29 de fevereiro cai em 28 nos anos comuns.
  - Para parar de repetir, escolha "Não repete" antes de concluir, ou apague a próxima.
  - A próxima aparece no mural na hora, com a data dela, mesmo que falte um ano. Esconder até perto do dia é uma decisão em aberto.
- **3, compromisso com hora.** "+ Compromisso", na agenda da Sala de Campanhas e na Agenda do celular, pede o nome, o dia e das que
  horas às que horas. Aparece no calendário (marca roxa quadrada) e no Gabinete do Dia.
  - Sai do tempo livre do dia, do plano do dia, da semana e do plano da noite. Quem não cadastrou rotina também tem o desconto, na
    capacidade das configurações.
  - Pode passar da meia-noite: ocupa os dois dias e aparece no calendário no dia em que começa.
  - Uma missão que já tinha horário continua no mesmo pedaço do dia quando um compromisso parte a janela em duas.
  - Apagar tem "Desfazer". Não avisa na hora: o lembrete é só de tarefas e hábitos.
- **24, "Aguardando".** Na ficha da tarefa (folha Contexto; no celular, logo na abertura), "Depende de alguém ou de algo?" pede
  quem ou o quê e, se quiser, o dia de cobrar.
  - Enquanto espera: não vence, não tira HP, não entra no plano nem no "O que fazer", e não ocupa lugar no limite de "Em andamento".
  - Continua no mural, com quem falta, o dia de cobrar e o botão "Chegou". O filtro de status ganhou "Aguardando".
  - No calendário, aparece no dia de cobrar, e não no do prazo. Nesse dia sai um aviso, junto com os de prazo, com o app aberto.
  - "Chegou" devolve a tarefa. O prazo que passou durante a espera vira hoje e não conta como adiamento.
  - Hábito não espera. A Revisão da semana mostra a lista.
- **7, exportar tudo.** Em Configurações, "Vigília e privacidade", o botão baixa um JSON com tarefas, hábitos, projetos, Descarga,
  diário, rotina, compromissos, registros e configurações.
  - Ficam de fora senhas, chaves, sessões, filas internas, a cópia que a memória usa na busca e o áudio do Bardo.
  - Toda coleção do banco está em uma lista, "sai" ou "fica de fora" (`data-export.catalog.ts`). Uma coleção nova sem lista derruba o
    teste.
- **22, modo ausência.** Em Configurações, "Planejamento", marca-se de que dia a que dia (até um ano, também no passado).
  - Nesses dias o jogo, os hábitos, a rotina, os avisos, o plano do dia, o da semana e o da noite param. Uma faixa pequena
    diz até quando e tem "Voltei antes".
  - O prazo gravado não muda: o que cai no período vence no primeiro dia de volta. A tela lista o que venceria, antes e depois de
    marcar.
  - Em dias que já passaram, a vida e a sequência voltam, com registro em "O que o app mudou". Apagar o período não tira de novo o
    que voltou.
  - O lembrete com a hora que a pessoa marcou continua tocando, e a tela diz isso.
- **23, volta depois de sumir.** Com 3 dias inteiros sem abrir o app, ou no fim de uma ausência de 3 dias ou mais, abre uma tela só:
  contar os dias como ausência (já vem marcado e devolve a sequência), escolher de 1 a 3 focos e remarcar o que venceu, tudo de uma
  vez ou uma a uma. "Agora não" fecha e não pergunta de novo.
  - Dias sem abrir o app não tiram vida, mesmo que a pessoa não os conte como ausência. A sequência só volta se contar.
  - O foco vencido passa para hoje. Remarcar aqui não conta como adiar. Hábito não perde a data nem é arquivado.
  - Tarefa vencida cobra vida uma vez só, ao sair da graça (decisão 4). Dia parado com o app aberto continua cobrando por dia, e
    a Sanidade continua caindo com tarefas atrasadas.
- **20, um só "guardar para depois".** Existe a Entrada da Descarga, com o que ainda não tem destino, e uma lista só, "Um dia".
  - Nela ficam juntos o que estava no Parking Lot, na Estante e nas arquivadas. Nada foi convertido no banco: só a leitura mudou.
  - Abre pela Descarga, pela Revisão da semana e pelos filtros do mural ("Um dia e lixeira"). Cada item tem "Trazer de volta" e
    "Apagar", este com "Desfazer". O pensamento volta para a Entrada; a tarefa, para o mural.
  - "Encerrar o dia" ficou com três destinos: Amanhã, Um dia e Quebrar.
- **11, revisão que esvazia a Descarga e escolhe prioridades.** A Revisão da semana tem sete passos: Semana, Ritmo, Descarga,
  Prazos (atrasadas e sem prazo juntas), Aguardando, Um dia e Próxima semana. Sem a Descarga ligada, são seis.
  - Até três prioridades, tiradas do que vence, de qualquer tarefa aberta ou escritas na hora. Cada mudança já fica guardada.
  - Aparecem no Gabinete do Dia (na vista "agora"), no celular e na aba Plano da Sala de Campanhas. Sem nenhuma escolhida, não
    ocupam lugar.
  - Só mostram: não mudam a ordem do plano nem valem XP. Somem depois de uma semana, e concluir a revisão renova as que ficaram.
- **24, "Aguardando" na revisão.** Em ordem de cobrar, com "Chegou" e "Cobrar em" (sete dias depois).
- **21, modo simples.** Com "Gamificação ligada" desmarcada, a Taverna sai da navegação, do celular e do Saguão, e o nível, o XP, os
  vitais e a sequência somem. A ficha do herói vira "Como estou", com check-in, alertas e corpo.
  - As Crônicas continuam, porque guardam o diário e as notas ([ADR-038](adr/038-rooms-by-purpose.md)); nelas só somem as entradas do
    jogo.
  - Os números dos atalhos das outras salas não mudam.
- **26, resumo do mês.** Aba "Mês" na Evolução: horas, missões e rotina, horas por projeto e o que ficou pronto, com o mês anterior ao
  lado. Também abre pelo primeiro passo da Revisão da semana.
  - O mês em andamento é comparado com o mesmo trecho do anterior. Do dia 1 ao 7, abre no mês que acabou.
- **10, meta da semana.** No hábito, "Vezes por semana", de 1 a 7, em qualquer dia de segunda a domingo. Dia livre não é falha.
  - Uma ocorrência aberta por vez, com o que falta ("Faltam 2 até domingo"). A sequência conta semanas, e só cai se a semana acabar
    abaixo da meta.
  - A primeira semana, se começou no meio, e a semana com ausência não contam como falha.
  - Com lembrete próprio, avisa só nos dias em que não há mais folga para cumprir a meta.
- **8, 16 e 26, áreas da vida** (decisão 5). Começam com saúde, casa, carreira, estudos e pessoas. Em Configurações → Planejamento dá
  para criar, renomear e apagar, até 12. Apagar uma área não apaga o que estava nela.
  - A área é opcional, no projeto e no hábito. O hábito sem área própria usa a do projeto, e a escolha vale para a série toda.
  - Filtro por área no mural e na Biblioteca. Na aba "Mês" da Evolução, horas e concluídas de cada área.
  - **Falta:** a área nas notas, que ainda não existem. Entra na Fatia 3.
- **9, vencimentos.** Um só cadastro para documento, conta, assinatura, casa, carro e outros, sem valores. Fica na Sala de Campanhas,
  no botão "Vencimentos", e aparece no calendário e no passo "Prazos" da Revisão da semana.
  - Sem repetição ou de tempos em tempos. O dia 31 vira o último dia nos meses curtos e volta a ser 31 depois.
  - Avisa uma vez com a antecedência escolhida e outra no dia, das 9h às 21h, com vários no mesmo aviso. No modo privado, sem os nomes.
  - Avisa também na ausência e no horário de silêncio, porque a conta vence do mesmo jeito.
  - "Paguei", "Renovei" ou "Resolvi" passa para a próxima data, com "Desfazer".
- **Corrigido junto:** o projeto com descrição ou objetivos em branco não salvava, e o livro fechava sem avisar. O calendário mostrava o
  hábito duas vezes no dia em que a série começou.

## QA

- [ ] Marcar um lembrete para daqui a 2 minutos e esperar com o app aberto: o aviso sai com "Concluir" e "Adiar 1 h"
- [ ] O mesmo com os avisos do navegador ativados e o app fechado: os botões funcionam no próprio aviso
- [ ] Desligar o Backend antes da hora e ligar depois: o aviso chega dizendo de quando era
- [ ] Adiar, e conferir a hora nova na ficha
- [ ] Mudar a hora, tirar o lembrete, ou concluir antes: não avisa na hora antiga
- [ ] Lembrete dentro do horário de silêncio: toca
- [ ] Modo privado: o aviso não diz o nome da tarefa
- [ ] Hábito com lembrete às 7h30: avisa no dia, nessa hora
- [ ] Capturar um pensamento, tocar em "Virar Tarefa" e confirmar direto: a tarefa nasce para amanhã, no Cotidiano
- [ ] O mesmo, com outro prazo e outro projeto
- [ ] Concluir no mural e desfazer: o painel fecha, a tarefa volta à coluna e não entra XP
- [ ] Concluir e não desfazer: o XP chega em alguns segundos
- [ ] Marcar um hábito como feito e desfazer: não aparece a ocorrência de amanhã
- [ ] Concluir no foco e pelo calendário, e desfazer
- [ ] Excluir uma tarefa e desfazer: ela volta como estava
- [ ] No celular: concluir, trocar de app antes de 6 s e voltar: a tarefa está concluída
- [ ] Criar um contrato sem prazo, e tirar o prazo de outro: os dois mostram "Sem prazo" e ficam no fim da lista
- [ ] Capturar um pensamento e tocar em "Deixar sem prazo" antes de criar
- [ ] Contrato que volta 30 dias depois de concluir: concluir e conferir a data do próximo e os passos desmarcados
- [ ] Contrato de todo ano: concluir e conferir a data do ano que vem
- [ ] Trocar para "Não repete" e concluir: nada volta
- [ ] As mesmas opções no celular
- [ ] Marcar um compromisso para amanhã: ele aparece no calendário e no Gabinete do Dia, e o tempo livre diminui
- [ ] Mudar o horário, apagar e desfazer
- [ ] O plano da noite não usa o horário do compromisso
- [ ] Pôr uma tarefa atrasada em espera: some do plano e deixa de aparecer como atrasada
- [ ] Tocar em "Chegou": a tarefa volta com o prazo de hoje
- [ ] Filtrar o mural por "Aguardando"
- [ ] Exportar tudo e abrir o arquivo: as tarefas, os projetos e as notas estão lá
- [ ] Compromisso e espera no celular
- [ ] Marcar uma ausência de hoje até depois de amanhã: a faixa aparece, o Gabinete diz que você está fora e nada fica atrasado
- [ ] Conferir a lista do que venceria e, depois, que os prazos continuam com a mesma data na ficha
- [ ] "Voltei antes" na faixa: o plano do dia volta
- [ ] Com as penalidades ligadas, marcar dias que já passaram: a vida e a sequência voltam, e "O que o app mudou" conta
- [ ] Apagar um período e desfazer
- [ ] Ficar 3 dias sem abrir o app: a tela da volta aparece; escolher os focos e remarcar o resto
- [ ] "Agora não" na tela da volta: ela não aparece de novo
- [ ] A ausência e a tela da volta no celular
- [ ] Abrir "Um dia": o que estava no Parking Lot, na Estante e nas arquivadas está lá
- [ ] Trazer de volta uma tarefa e um pensamento; apagar outro e desfazer
- [ ] Fazer a Revisão da semana inteira, esvaziando a Descarga e escolhendo três prioridades
- [ ] As prioridades aparecem no Gabinete do Dia, na aba Plano e no celular; concluir uma tarefa da lista a marca como feita
- [ ] Desligar o jogo em Configurações: a Taverna e o nível somem, e o resto continua funcionando; ligar de novo
- [ ] Abrir "Mês" na Evolução, voltar um mês e conferir as horas
- [ ] A revisão, "Um dia" e o "Mês" no celular
- [ ] Criar um hábito de 3 vezes por semana, marcar uma vez e conferir que faltam 2, sem falha no dia seguinte
- [ ] Trocar um hábito diário para "Vezes por semana"
- [ ] Pôr uma área num projeto e em um hábito, e filtrar o mural e a Biblioteca por ela
- [ ] Renomear uma área e apagar outra: os projetos continuam lá
- [ ] Abrir o "Mês" e conferir as horas de cada área
- [ ] Cadastrar uma conta que vence todo mês, tocar em "Paguei", conferir a próxima data e desfazer
- [ ] Cadastrar um documento que vence amanhã, com aviso um dia antes: o aviso chega entre 9h e 21h
- [ ] Os vencimentos aparecem no calendário e na Revisão da semana
- [ ] Salvar um projeto com os objetivos em branco
- [ ] Áreas e vencimentos no celular

## O que falta

Ordem de 24/12/2026. O número entre parênteses é o do item. O item 5 (tarefa sem prazo e repetição comum), a
Fatia 1 (1), a Fatia 2 (22 e 23), a Fatia 4 (3, 7 e 24), a Fatia 6 (11, 20, 21, 24 e 26) e a Fatia 7 (8, 9, 10 e 26) já estão feitos, e
por isso não aparecem abaixo.

**Regra da fase:** nada aqui dá XP nem pede preenchimento diário. Rota nova usa `@CurrentUser()` e nunca recebe `:userId`
([ADR-025](adr/025-single-owner-session.md)).

### Decisões que faltam

| #   | Pergunta                                                 | Recomendação                                                                                                      | Trava   |
| --- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------- |
| 1   | Qual é o app de notas atual, e em que formato exporta?   | Só a pessoa sabe. Um arquivo exportado, mesmo com poucas notas, já basta                                          | Fatia 3 |
| 2   | Onde as notas ficam?                                     | Na Biblioteca, ao lado dos projetos, sem criar sala nova                                                          | Fatia 3 |
| 6   | Uma chave que só cria itens na Descarga, e outra do MCP? | Sim, separadas da do Guardião, cada uma com a sua lista curta de rotas. É decisão de segurança, a confirmar antes | Fatia 8 |

### O que já existe e será reaproveitado

| O que              | Onde está                                                            | Para que serve aqui                                           |
| ------------------ | -------------------------------------------------------------------- | ------------------------------------------------------------- |
| Áreas da vida      | `Backend/src/life-areas`, `Frontend/composables/useLifeAreas.ts`     | A área nas notas (16)                                         |
| Lixeira de 30 dias | `task_trash` e `/task-archive`                                       | Guardar também as notas apagadas (19)                         |
| Fila sem internet  | `Frontend/composables/offline/outbox.ts`                             | Notas escritas sem conexão (15)                               |
| Memória            | `Backend/src/memory` ([ADR-035](adr/035-memory-of-what-was-done.md)) | Notas entram na busca por sentido, menos as particulares (19) |
| Chave por aparelho | `device_credentials` e `guardian-device.decorator.ts`                | Modelo para as chaves novas (13, 25)                          |

### Fatia 3: notas, para largar o outro app

- [ ] ADR das notas: onde ficam, o formato do texto e o que vai para a IA.
- [ ] Coleção própria. Criar, editar, apagar e buscar, com título e texto formatado limpo contra código malicioso (6).
- [ ] "Particular", lixeira e backup desde o começo: depois, as notas já teriam passado pela IA (19).
- [ ] Nota nova em até 2 toques de qualquer tela, salva sozinha, também sem internet e no celular (15).
- [ ] Mudança em dois aparelhos guarda as duas versões (15).
- [ ] Importar com prévia, mantendo títulos e datas. Repetir não duplica (14).
- [ ] As notas que nasceram na Descarga passam para o lugar novo e saem das Crônicas sem se perder (18).
- [ ] Área na nota, com as mesmas áreas dos projetos e hábitos (8, 16).

**Parada:** usar por uma semana antes de apagar o outro app.

### Fatia 5: notas ligadas ao resto

- [ ] Ligar a nota a projeto, tarefa e outra nota, e mostrar a volta em cada um (16).
- [ ] Fixadas, recentes, etiquetas e notas na busca do app, que hoje só acha tarefas e projetos (17).
- [ ] Um trecho vira tarefa com 1 toque e fica ligado (18).
- [ ] Notas na memória da conversa do projeto, menos as particulares. Fecha a pendência da [Fase 16](FASE-16-CHECKLIST.md) (19).

### Fatia 8: entradas de fora

- [ ] Google Agenda só para leitura. Avaliar o endereço secreto da agenda (iCal), que dispensa login do Google (12).
- [ ] Compartilhar do celular, atalho no Windows e voz, com a chave que só cria itens na Descarga (13).
- [ ] Servidor MCP para consultar e criar, sem apagar nada e sem ver nota particular (25).

### Fechamento

- [ ] Testes, tipos, lint e build do `Backend` e do `Frontend`.
- [ ] Telas em 1920×940, 1440×900, 1280×1000 e no celular a partir de 360px.
- [ ] Tabela da Fase 17B em `REQUISITOS.md` atualizada a cada fatia.
