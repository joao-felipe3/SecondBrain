# Fase 15B: checklist do Espelho, da Carga e do Plano Pessoal

Branch `feat/phase-15b-mirror`. Os números entre parênteses são os itens da Fase 15 em [REQUISITOS.md](REQUISITOS.md). Vem depois da
[Fase 15A](FASE-15A-CHECKLIST.md), que registra o trabalho feito sem cronômetro.

Rota nova usa `@CurrentUser()` e nunca recebe `:userId` ([ADR-025](adr/025-single-owner-session.md)). O tom é sempre de
investigação, nunca de cobrança (17), e nenhum bloco impede de encerrar o dia
([ADR-024](adr/024-progress-suggestions-and-city-places.md)).

## Decidido em 23/12/2026

- **Nota da sessão:** de 1 a 5, opcional, só em sessões de 25 min ou mais.

## A decidir antes de programar

Perguntas para a pessoa dona do app. O texto entre parênteses é a sugestão, não uma decisão.

**Antes da Fatia 2**

- [ ] Onde a conversa aparece: logo ao concluir a tarefa ou junto no "Encerrar o dia"? (No "Encerrar o dia", para não interromper.)
- [ ] O que conta como desvio? (Levar o dobro do planejado ou mais, metade ou menos, ou 3 adiamentos.)
- [ ] Quantas conversas por dia e quantas perguntas em cada? (Uma por dia, até 3 perguntas com opções prontas.)
- [ ] A IA participa? (Não na primeira versão: opções prontas, sem gasto de créditos.)

**Antes da Fatia 3**

- [ ] Com quantas repetições um motivo vira padrão? (4 em 30 dias, e mais do que nos outros horários ou tipos.)
- [ ] Com "Definição Ruim" recorrente, o app avisa ou bloqueia ao criar uma tarefa vaga? (Só avisa.)

**Antes da Fatia 4**

- [ ] A semana leve é uma sugestão ou muda o plano sozinha? (Sugestão, com 1 toque para aceitar.)
- [ ] Os "atributos cognitivos" são os quatro do requisito (escrita, estudo, execução e manutenção)? De onde sai o de cada tarefa?

## O que já existe e será reaproveitado

| O que                               | Onde está                           | Para que serve aqui                                 |
| ----------------------------------- | ----------------------------------- | --------------------------------------------------- |
| Tempo, interrupções e troca de foco | `pomodoro_sessions`                 | Diário e contexto da conversa (12, 25)              |
| Trabalho sem cronômetro confirmado  | `pomodoro_sessions`, tipo `tracked` | Diário e carga; não conta como foco                 |
| Esforço percebido (RPE) e previsão  | `effort_logs`                       | Carga, e "o que enganou a estimativa?" (20, 25, 26) |
| Fechamento do Bloco Maker           | campo `debrief` da sessão           | Não perguntar de novo o que já foi respondido (11)  |
| Regras "se X, então Y"              | `if_then_rules`                     | Guardar a regra que a pessoa confirmar (19)         |
| Planos WOOP e tarefa em passos      | `woop_plans`, dividir em passos     | Intervenções para ansiedade e evitação (18)         |
| Energia do dia e Quests             | módulos `gamification` e `recovery` | Dias de recuperação e ajuste de carga (22, 24)      |

## Fatia 1: diário de treino

Vem primeiro porque as outras leem os mesmos dados.

- [x] Linha do tempo das sessões com duração, foco, interrupções, RPE e qualidade de 1 a 5 (25).
- [x] Deixar claro o que foi medido com cronômetro e o que foi confirmado depois (25).
- [x] Guardar cada adiamento com a data, em `task_history`. Os antigos continuam só como total, porque a data deles nunca
      foi guardada (12).
- [x] Uma leitura única do histórico da tarefa: criação, início, pausas, adiamentos e conclusão (12).

## Fatia 2: conversa curta ao terminar

- [ ] Detectar o desvio relevante e propor no máximo uma conversa (11).
- [ ] Perguntas: o que funcionou, onde travou, o obstáculo real e uma correção (11).
- [ ] Resposta em categorias: Definição Ruim, Tarefa Grande Demais, Falta de Material, Fadiga/Cansaço, Interrupções e
      Ansiedade/Evitação (13, 14).
- [ ] "O que enganou a estimativa?", com opções, para melhorar as previsões (20).
- [ ] Bloco próprio no "Encerrar o dia", depois do preparo de amanhã. Pular não custa nada (11, 17).
- [ ] Interruptor próprio nas Configurações.

## Fatia 3: padrões e regras

Precisa de algumas semanas de respostas da Fatia 2.

- [ ] Agregar os motivos por tarefa, etiqueta, tipo e horário (15).
- [ ] Mostrar um padrão só com amostra suficiente, dizendo em quantas vezes se baseia (15, 21).
- [ ] Procrastinação: hora, tipo de tarefa, energia baixa e tarefa ambígua como gatilhos (21).
- [ ] Propor "se X, então Y", que só vira regra ativa com confirmação (19, 21).
- [ ] Ansiedade ou evitação: uma intervenção guiada, registrando qual funcionou (18).
- [ ] Aviso ao criar tarefa vaga, quando "Definição Ruim" se repetir (16).

## Fatia 4: carga e periodização

Também precisa de histórico: a carga crônica olha cerca de 6 semanas para trás.

- [ ] Carga do dia a partir de duração e RPE, com fadiga recente, carga de base e o saldo entre as duas (26).
- [ ] Painel semanal com aviso de excesso e sugestão de descanso. Não é diagnóstico de saúde, e a tela diz isso (26).
- [ ] Sem histórico suficiente, dizer que ainda não sabe, em vez de mostrar um número (26).
- [ ] Semanas pesadas, médias e leves, com dias de recuperação, junto dos Blocos Maker e das Quests de Recuperação (22).
- [ ] Um ou dois atributos em foco e os outros em manutenção (23).
- [ ] Ajuste do plano quando a semana não sai como esperado, com o motivo e a opção de ignorar (24).

## Fatia 5: plano pessoal

- [ ] Diagnóstico inicial a partir do que o app já sabe, perguntando só o que falta (27).
- [ ] Plano de 4 a 8 semanas: uma habilidade principal, uma de apoio, uma rotina de manutenção e as métricas (28).
- [ ] Coleção de técnicas "quando eu travo, eu faço X" (29).
- [ ] Um padrão confirmado pode virar uma nota de técnica, ligada ao contexto e sugerida em tarefas parecidas (30).

## Fechamento

- [ ] `Backend` e `Frontend`: testes, lint e build.
- [ ] QA com uso real: a conversa ajuda ou incomoda? Quantas foram puladas?
- [ ] Tabela da Fase 15 em `REQUISITOS.md` atualizada.
