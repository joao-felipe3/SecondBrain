# Fase 15B: checklist do Espelho, da Carga e do Plano Pessoal

Branch `feat/phase-15b-mirror`. Os números entre parênteses são os itens da Fase 15 em [REQUISITOS.md](REQUISITOS.md). Vem depois da
[Fase 15A](FASE-15A-CHECKLIST.md), que registra o trabalho feito sem cronômetro.

Rota nova usa `@CurrentUser()` e nunca recebe `:userId` ([ADR-025](adr/025-single-owner-session.md)). O tom é sempre de
investigação, nunca de cobrança (17), e nenhum bloco impede de encerrar o dia
([ADR-024](adr/024-progress-suggestions-and-city-places.md)).

## Decidido em 23/12/2026

- **Nota da sessão:** de 1 a 5, opcional, só em sessões de 25 min ou mais.
- **Conversa ao terminar:** aparece no "Encerrar o dia". Desvio é levar o dobro do planejado ou mais, metade ou menos, ou
  3 adiamentos. Uma conversa por dia, até 3 perguntas com opções prontas, sem IA na primeira versão.

## O que espera uma decisão

As perguntas em aberto, as opções e os números provisórios estão em [FASE-15B-PENDENCIAS.md](FASE-15B-PENDENCIAS.md). Os
itens sem marca nas fatias abaixo dependem delas.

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

- [x] Detectar o desvio relevante e propor no máximo uma conversa (11).
- [x] Perguntas: o que funcionou, onde travou, o obstáculo real e uma correção (11).
- [x] Resposta em categorias: Definição Ruim, Tarefa Grande Demais, Falta de Material, Fadiga/Cansaço, Interrupções e
      Ansiedade/Evitação (13, 14).
- [x] "O que enganou a estimativa?", com opções, para melhorar as previsões (20).
- [x] Bloco próprio no "Encerrar o dia", depois do preparo de amanhã. Pular não custa nada (11, 17).
- [x] Interruptor próprio nas Configurações.

## Fatia 3: padrões e regras

Precisa de algumas semanas de respostas da Fatia 2.

- [x] Agregar os motivos por tarefa, etiqueta, tipo e horário (15).
- [x] Mostrar um padrão só com amostra suficiente, dizendo em quantas vezes se baseia (15, 21).
- [x] Procrastinação: hora, tipo de tarefa, energia baixa e tarefa ambígua como gatilhos (21).
- [x] Propor "se X, então Y", que só vira regra ativa com confirmação (19, 21).
- [x] Ansiedade ou evitação: botão "Difícil começar?" na folha da tarefa adiada, registrando o que ajudou
      ([ADR-029](adr/029-start-help-on-stuck-tasks.md)) (18).
- [x] Aviso ao criar tarefa vaga, quando "Definição Ruim" se repetir; nunca bloqueia (16).

## Fatia 4: carga e periodização

Também precisa de histórico: a carga crônica olha cerca de 6 semanas para trás.

- [x] Carga do dia a partir de duração e RPE, com fadiga recente, carga de base e o saldo entre as duas (26).
- [x] Painel semanal com aviso de excesso e sugestão de descanso. Não é diagnóstico de saúde, e a tela diz isso (26).
- [x] Sem histórico suficiente, dizer que ainda não sabe, em vez de mostrar um número (26).
- [x] Semana leve sugerida pela carga e aceita com um toque ([ADR-028](adr/028-light-week-suggestion.md)) (22).
- [ ] Semanas pesadas e médias, e dias de recuperação, junto dos Blocos Maker e das Quests de Recuperação (22).
- [x] Tipo de trabalho por projeto, com troca na tarefa, e o tempo por tipo no painel ([ADR-026](adr/026-work-types-from-projects.md)).
- [x] Um ou dois projetos em foco e os outros em manutenção ([ADR-031](adr/031-cycle-plan.md)) (23).
- [x] Ajuste do plano quando a semana não cabe, com o motivo e a opção de ignorar
      ([ADR-032](adr/032-week-adjustments.md)) (24).

## Fatia 5: plano pessoal

- [x] Mostrar o que o app já sabe da pessoa e o que ainda não sabe (27).
- [x] Três perguntas opcionais para o que o app não observa ([ADR-030](adr/030-self-reported-baseline.md)) (27).
- [x] Plano de 4 a 8 semanas: um projeto principal, um de apoio, um hábito para manter e as métricas
      ([ADR-031](adr/031-cycle-plan.md)) (28).
- [x] Coleção de técnicas "quando eu travo, eu faço X" (29).
- [x] Um padrão confirmado pode virar uma nota de técnica, ligada ao contexto e sugerida em tarefas parecidas (30).

## Fechamento

- [ ] `Backend` e `Frontend`: testes, lint e build.
- [ ] QA com uso real: a conversa ajuda ou incomoda? Quantas foram puladas?
- [x] Tabela da Fase 15 em `REQUISITOS.md` atualizada.
