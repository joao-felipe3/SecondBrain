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
  - Apagar tem "Desfazer".
  - **Aviso:** na hora, 10 ou 30 minutos, 1 ou 2 horas, ou 1 dia antes. Um compromisso novo já vem com 1 hora; os que existiam
    antes de 01/01/2027 seguem sem aviso até alguém escolher. Chega com o app fechado, também no horário de silêncio, e abre o dia
    dele no calendário. Com o servidor desligado na hora, chega depois dizendo quanto falta, até 10 minutos depois do começo.
  - **Repetição:** toda semana, a cada 2 semanas, todo mês no dia N ou na enésima segunda (terça, ...), todo ano, ou a cada N dias,
    semanas ou meses, com fim opcional. O dia 31 cai no último dia dos meses curtos.
  - Ao abrir um dia da série, o cartão pergunta se a mudança vale para "Só este dia" ou "Deste em diante". O que já passou não muda.
  - **Onde** e **Anotação** são opcionais. O lugar aparece no calendário e no aviso; no modo privado, o aviso não diz nem o nome nem
    o lugar.
  - Os compromissos que o app cria sozinho (preparo da semana, treino, relacionamentos) seguem sem aviso próprio.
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
  - As Crônicas continuam, porque guardam o diário ([ADR-038](adr/038-rooms-by-purpose.md)); nelas só somem as entradas do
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
  - A área também vale para as notas.
- **9, vencimentos.** Um só cadastro para documento, conta, assinatura, casa, carro e outros, sem valores. Fica na Sala de Campanhas,
  no botão "Vencimentos", e aparece no calendário e no passo "Prazos" da Revisão da semana.
  - Sem repetição ou de tempos em tempos. O dia 31 vira o último dia nos meses curtos e volta a ser 31 depois.
  - Avisa uma vez com a antecedência escolhida e outra no dia, das 9h às 21h, com vários no mesmo aviso. No modo privado, sem os nomes.
  - Avisa também na ausência e no horário de silêncio, porque a conta vence do mesmo jeito.
  - "Paguei", "Renovei" ou "Resolvi" passa para a próxima data, com "Desfazer".
- **6, 15, 16, 18 e 19, notas** (decisões 1 e 2, [ADR-039](adr/039-notes.md)). Ficam na Biblioteca, no botão "Notas", com título opcional e
  texto com título, lista, negrito e lista de marcar.
  - Nota nova em dois toques de qualquer sala: Descarga → "Nova nota" no computador, ou a tecla N; Mais → "Nova nota" no celular.
  - Guarda sozinha, também sem internet. Se a mesma nota mudou em dois aparelhos, as duas versões ficam e o app avisa.
  - Busca, filtro por área, "Particular" e lixeira de 30 dias. Entram no "Exportar tudo" e no backup.
  - Notas não particulares entram na memória da conversa do projeto quando a memória está ligada ([ADR-035](adr/035-memory-of-what-was-done.md)); notas marcadas como particulares ou apagadas saem da memória na hora (mesmo com ela desligada) e nunca vão para a IA. A Descarga que vira nota sai como Descarga e passa a responder como nota.
  - As que nasceram na Descarga saem das Crônicas e vão para as Notas sozinhas, ao abrir a versão nova.
  - Nada conta notas nem pede que se escreva uma: servem para quando bater a necessidade.
  - **Ligações (16).** No pé da nota, "+ Ligar" procura projeto, tarefa ou outra nota. Tocar no nome abre, e o ✕ tira. A tarefa (aba
    Contexto) e o projeto (Visão geral; no celular, o índice do tomo) mostram as notas que apontam para eles e abrem uma nova já ligada.
    A nota citada mostra quem a cita.
  - **Trecho vira tarefa (18).** Lendo, vale o texto selecionado; escrevendo, a seleção ou a linha do cursor; sem seleção na leitura, a nota
    toda. A tarefa nasce sem prazo, no projeto da nota se ela tem um só, e fica ligada.
  - **Limites:** hábito não pode ser ligado, porque cada dia é uma tarefa nova. Criar a tarefa pede internet; ligar, não.
- **25 e parte do 13, entradas de fora** (decisão 6, [ADR-040](adr/040-outside-keys.md)). Cada entrada tem a sua chave, criada e cancelada em
  Configurações → Vigília e privacidade, sem mexer na do Guardião.
  - **Claude:** consulta o dia, tarefas, projetos e Descarga; cria tarefa, nota e item da Descarga. Não apaga, não conclui e não muda nada.
  - Ler as notas começa desligado e tem um botão na chave. As particulares nunca saem.
  - **Ctrl+Alt+D no Windows:** abre uma linha em qualquer programa, e o texto vai para a Descarga, com ou sem internet na hora. Fica no
    Guardião, que precisa ser gerado de novo.
- **Resto do 13, entrada pelo celular** (01/01/2027, [ADR-043](adr/043-android-app.md)). "Compartilhar → Guardar na Descarga" de qualquer app,
  e "Ditar" ao segurar o ícone, sem abrir o SecondBrain. Sem internet, o texto espera no celular.
  - Na Descarga, um microfone ao lado do campo (no app Android e nos navegadores que têm ditado).
  - O link guardado abre com um toque, e o trecho longo começa recolhido. Cabem 2.000 caracteres.
  - "Virar Tarefa" usa a primeira linha como nome e guarda o texto inteiro na descrição.
- **12, Google Agenda:** saiu dos requisitos em 25/12/2026, porque ele não é usado. Os compromissos são cadastrados no app (item 3).
- **14, importar do outro app:** saiu dos requisitos em 25/12/2026. O app era o ColorNote, e as notas de lá já não são usadas.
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
- [ ] Compromisso para daqui a 11 minutos, com aviso de 10: o aviso chega com o app fechado, e tocar nele abre o dia
- [ ] Mudar a hora ou apagar antes: o aviso antigo não chega
- [ ] Compromisso de toda semana: mudar só um dia, mudar "Deste em diante", apagar um dia e desfazer
- [ ] "Toda primeira segunda" e "a cada 15 dias": conferir as datas no mês seguinte
- [ ] Os campos novos no celular: o cartão cabe na tela sem rolar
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
- [ ] Escrever uma nota pela tecla N e outra pela Descarga, fechar e achar as duas na Biblioteca
- [ ] Colar uma lista, tocar em "Lista de marcar" e marcar itens
- [ ] Escrever uma nota no celular em modo avião, voltar a conexão e ver a nota no computador
- [ ] Apagar uma nota, desfazer, apagar de novo e restaurar pela lixeira
- [ ] As notas antigas da Descarga estão nas Notas, com a data certa, e não aparecem mais nas Crônicas
- [ ] Pôr uma área em uma nota e filtrar por ela
- [ ] Fixar uma nota: ela sobe para o alto da lista, e desafixar a devolve
- [ ] Pôr duas etiquetas numa nota, filtrar por uma e tirar a outra
- [ ] Buscar (`/`, Ctrl+K ou "Buscar" no Mais) uma palavra ou etiqueta de uma nota e abrir pelo resultado
- [ ] Ligar uma nota a um projeto e a uma tarefa: ela aparece nos dois, e tocar nos nomes abre cada um
- [ ] Pela tarefa e pelo projeto, escrever uma nota nova: ela já nasce ligada
- [ ] Ligar uma nota a outra: a outra mostra "Citada em"
- [ ] No celular, segurar o dedo num trecho da nota e tocar em "Trecho vira tarefa": a tarefa tem só o trecho e fica ligada
- [ ] Ligar uma nota em modo avião, voltar a conexão e ver a ligação no computador
- [ ] Com a memória ligada em Configurações, perguntar na conversa de um projeto sobre uma nota não particular (aparece como fonte `Nota de ...`) e conferir que uma nota marcada como Particular nunca aparece e sai da memória na hora ao marcar
- [ ] Criar a chave do Claude, colar o comando no terminal e perguntar "o que tenho para hoje?"
- [ ] Pedir "anota isso" e achar o item na Descarga
- [ ] Pedir uma nota: ele diz que não pode ler. Ligar a leitura e pedir de novo; uma nota particular não aparece
- [ ] Com o Guardião novo e a chave de captura, apertar Ctrl+Alt+D em outro programa e achar o texto na Descarga
- [ ] Cancelar uma das chaves: a outra e o Guardião continuam funcionando
- [ ] Com o APK novo, compartilhar uma página do Chrome em "Guardar na Descarga": o Chrome continua aberto, e o título e o link estão na Descarga
- [ ] O mesmo em modo avião: o item aparece na Descarga depois que a conexão volta, uma vez só
- [ ] Segurar o ícone do app, tocar em "Ditar" e falar: o texto vai para a Descarga
- [ ] O microfone ao lado do campo da Descarga põe o texto no campo, sem capturar sozinho
- [ ] Tocar no link guardado: a página abre fora do app
- [ ] Virar Tarefa com um link: o título é o nome, e o link está na descrição

## O que falta

Ordem de 24/12/2026. O número entre parênteses é o do item. O item 5 (tarefa sem prazo e repetição comum), a
Fatia 1 (1), a Fatia 2 (22 e 23), a Fatia 3 (6, 15 e parte do 18 e do 19), a Fatia 4 (3, 7 e 24), a Fatia 6 (11, 20, 21, 24 e 26), a Fatia 7 (8, 9, 10 e 26) e parte da Fatia 8 (13 e 25) já estão feitos, e
por isso não aparecem abaixo.

**Regra da fase:** nada aqui dá XP nem pede preenchimento diário. Rota nova usa `@CurrentUser()` e nunca recebe `:userId`
([ADR-025](adr/025-single-owner-session.md)).

### O que já existe e será reaproveitado

| O que   | Onde está                                                            | Para que serve aqui                                           |
| ------- | -------------------------------------------------------------------- | ------------------------------------------------------------- |
| Notas   | `Backend/src/notes` e `Frontend/composables/useNotes.ts`             | Ligações, etiquetas e trecho que vira tarefa (16, 17 e 18)    |
| Memória | `Backend/src/memory` ([ADR-035](adr/035-memory-of-what-was-done.md)) | Notas entram na busca por sentido, menos as particulares (19) |

### Fatia 5: notas ligadas ao resto

- [x] Ligar a nota a projeto, tarefa e outra nota, e mostrar a volta em cada um (16). Feito em 01/01/2027.
- [x] Fixadas, recentes, etiquetas e notas na busca do app (17). Feito em 27/12/2026: "recentes" é a própria ordem da lista.
- [x] Um trecho vira tarefa com 1 toque e fica ligado (18). Feito em 01/01/2027.
- [x] Notas na memória da conversa do projeto, menos as particulares. Fecha a pendência da [Fase 16](PENDENCIAS-QA-FASES-13-A-16.md) (19). Feito em 28/12/2026.

### Fatia 8: entradas de fora

- [x] Compartilhar do celular e voz (13). Feito em 01/01/2027, pela sessão do app Android em vez da chave ([ADR-043](adr/043-android-app.md)). Pede o APK novo.
- [ ] Conectar o Claude do navegador e do celular, que exige OAuth e endereço público. Depende da hospedagem (25).

### Fechamento

- [ ] Testes, tipos, lint e build do `Backend` e do `Frontend`.
- [ ] Telas em 1920×940, 1440×900, 1280×1000 e no celular a partir de 360px.
- [ ] Tabela da Fase 17B em `REQUISITOS.md` atualizada a cada fatia.
