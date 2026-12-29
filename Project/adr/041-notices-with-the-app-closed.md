# ADR-041: Com o app fechado, quem avisa é o servidor

- **Status**: ✅ Aceito (26/12/2026)
- **Domínio**: Backend e Frontend

## Contexto

Os itens 16 e 30 da Fase 17 pedem os avisos no celular e na Galaxy Fit3, que só mostra as notificações do celular. Já chegavam os
lembretes, os vencimentos, os prazos e o fim do dia. Faltavam o fim do foco e da pausa, a pausa do foco longo, as âncoras e os avisos da
Vigília e do Guardião.

Esses dependiam de uma tela aberta. O cronômetro vive no navegador, e as regras com hora só apareciam como cartão no app. No celular isso
não basta: o Android para a página poucos minutos depois de ela sair da frente, e quem consegue avisar é o service worker, acordado pelo
servidor.

## Decisão

### O cronômetro continua do navegador, e o servidor guarda uma cópia

Cada navegador conta o que corre nele em `PUT /running-sessions/:device`: o tipo, quanto falta, a pausa que vem depois e a hora de parar
um pouco num foco longo.

- **O tempo vai como "faltam tantos segundos".** O relógio errado de um aparelho não atrasa nem adianta o aviso.
- **A cópia só serve para avisar.** Ela não registra sessão, não rende XP e some sozinha. Sem internet, o foco funciona como antes.
- **Com a tela acordada, ela avisa.** Mostra o fim e conta na hora, e só os outros aparelhos recebem a notificação.
- **Sem a palavra dela em 4 segundos, avisa o servidor.** Ele segue para a pausa que viria e avisa o fim dela também.

### Cada aviso sai uma vez e é conferido na entrega

As âncoras e a Vigília passam pela fila ([ADR-033](033-background-jobs-and-app-changes.md)), com uma chave por aviso. Na hora de entregar, o
servidor relê tudo: âncora já respondida, regra dispensada, dia de ausência ou opção desligada não avisam. Com mais de 10 minutos de
atraso, porque o servidor estava desligado, o aviso também não sai.

### Da Vigília, só sai o que acontece fora do app

O motor publica `intervention.opened` quando um aviso nasce ou um adiamento vence. Vão para o celular:

- o que tem hora escolhida pela pessoa: a regra com hora e o adiamento;
- o que acontece longe do app: a distração vista pelo Guardião, a fonte cadastrada, a cota e a pausa do foco.

O aviso que responde a um gesto feito no app, como adiar uma tarefa três vezes, fica no app: a pessoa está olhando para ele. Com o app na
frente, o cartão basta, e o service worker não repete o aviso.

**Um aviso esquecido não cala os próximos.** Antes, um cartão sem resposta segurava todos os do mesmo tipo, e com o app fechado eles
nunca mais apareceriam. Agora, depois de uma hora ele dá lugar ao seguinte, e cada regra com hora tem o próprio aviso.

### O que passa pelo silêncio

O que tem a hora escolhida pela pessoa toca também no horário de silêncio: lembretes, vencimentos, âncoras, regras com hora, adiamentos e
o cronômetro. A distração e a cota não tocam nele. "Silenciar notificações" cala tudo.

### O que o modo privado esconde

As tarefas presas a uma âncora viram a contagem, e o aviso da Vigília vira "Toque para ver no app", porque o texto da regra foi escrito
pela pessoa. O cronômetro não cita a missão, e o nome da âncora continua, como pede o item 10.

## Botões no aviso (item 31, 27/12/2026)

- O que é do servidor (concluir a missão, marcar a âncora, fechar ou adiar um aviso da Vigília) o service worker responde direto, em
  `POST /api/notice-actions`, com uma chave de uso único que vai no próprio aviso, como a dos lembretes.
- O relógio do foco vive no navegador, então "Pausar" e o "Mais 10 min" do foco abrem o app, que aplica o toque. Um aviso com mais de 30 min
  não mexe no relógio.
- O "Mais 10 min" do foco vai só à inscrição do navegador que conta o relógio. No fim do foco ele é um sprint, para não contar um pomodoro.
- O Chrome mostra no máximo dois botões: a nota de esforço de 1 a 5 fica no app.

## O cronômetro visto de outro aparelho (item 21, 29/12/2026)

- O navegador passou a contar o relógio ao servidor também com os avisos desligados. Nesse caso vão só o tipo, quanto falta e se é um
  celular: sem inscrição de push e sem a pausa ultradiana, que continua sendo da tela.
- Os outros aparelhos leem em `GET /api/running-sessions/:device/others` e mostram uma linha ("Foco no computador · faltam 12 min"), sem
  o nome da missão. O aviso ao vivo `pomodoro` diz quando ler de novo.
- A linha só informa. Controlar o relógio de longe faria do servidor o dono do cronômetro, a alternativa recusada abaixo.
- Cronômetro pausado não aparece: para o servidor, nada corre.

## Onde no código

- `Backend/src/closed-app-notices/`: `running-sessions.service.ts` (cronômetro), `anchor-notices.service.ts` e `vigil-notices.service.ts`.
  O módulo fica por cima dos assuntos, que não o conhecem.
- `Backend/src/monitoring/services/intervention-engine.service.ts`: o evento, os adiamentos e o aviso esquecido.
- `Frontend/features/pomodoro/composables/useRunningSession.ts` (montado em `app.vue`) e `Frontend/public/sw.js`.
- `Frontend/features/settings/components/PushSettingsSection.vue`: as escolhas, em Configurações, Avisos.

## Consequências

- Com o servidor desligado, só avisa quem está com o app aberto.
- Com os avisos ligados em dois aparelhos, o foco feito em um avisa nos dois.
- No computador com os avisos ligados no navegador, a cota aparece duas vezes: na janela do Guardião e na notificação.
- Um aparelho mostra o cronômetro que corre em outro (item 21, seção abaixo).

## Alternativas

- **O servidor como dono do cronômetro.** Sem internet o foco pararia, e ele precisa funcionar assim (item 15).
- **Agendar a notificação no próprio navegador.** O Chrome testou essa função e desistiu dela.
- **Esperar o app nativo.** Ele poderia avisar sem servidor, mas os avisos são úteis antes dele (item 17).

## Validação

- `closed-app-notices.integration.spec.ts` e `running-sessions-timer.spec.ts` no Backend; `running-session.spec.ts` e `push-check.spec.ts`
  no Frontend.
- Dois navegadores Chrome com o push de verdade, um no papel do computador e outro no do celular, num servidor de teste. Falta o celular
  com a Fit3: os passos estão no [checklist](../FASE-17-AVISOS-NO-CELULAR-CHECKLIST.md).
