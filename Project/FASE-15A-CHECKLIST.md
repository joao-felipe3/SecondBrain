# Fase 15A: checklist do Progresso Automático

Branch `feat/phase-15a-progress`. Os números entre parênteses são os itens da Fase 15 em [REQUISITOS.md](REQUISITOS.md). O formato das
sugestões está na [ADR-024](adr/024-progress-suggestions-and-city-places.md).

Em paralelo com a [base do release](FASE-17-RELEASE-CHECKLIST.md). Rota nova usa `@CurrentUser()` e nunca recebe `:userId`
([ADR-025](adr/025-single-owner-session.md)). A Fatia 4 (Guardião) vem primeiro na fila de merge, porque o release mexe no mesmo cliente.

## Decidir antes de escrever código

- [ ] **GitHub antes do release:** o webhook exige um endereço público, que só existe depois da Fase 17. Sugestão: construir sobre o
      webhook que já existe, testar com avisos simulados e ligar de verdade no release.
- [ ] **Sessão aceita rende o quê:** conta como tempo e progresso, mas dá XP, Fluxo e dano como uma sessão com cronômetro? Sugestão:
      contar tempo e progresso, sem combate.
- [ ] **Qual calendário** entra no item 5: só o do app ou também um externo (Google)?

## Fatia 1: sugestões e vínculos

- [ ] Módulo de progresso com a sugestão da ADR-024, sem repetir a mesma `evidenceKey` (6).
- [ ] Aceitar, editar e descartar, passando por tarefas e Pomodoro, sem sobrepor sessões (6).
- [ ] Vincular a tarefa a repositório ou branch, pasta, documento, evento e site, à mão (1).
- [ ] Um interruptor por fonte, desligado por padrão, dizendo o que coleta (10).
- [ ] Sugestão de vínculo pela IA ao criar ou editar a tarefa, com confirmação (1).

## Fatia 2: caixa de confirmação

Vem cedo para cada fonte nova já ter onde aparecer.

- [ ] Bloco próprio no "Encerrar o dia": aceitar tudo, editar ou descartar com 1 toque (7).
- [ ] Funciona também na versão rápida da manhã seguinte, e nunca impede de encerrar (7).
- [ ] Sem sugestão, o bloco não aparece (7).

## Fatia 3: GitHub

- [ ] Commit ou branch com o ID da tarefa vira progresso sugerido (2).
- [ ] Merge do PR sugere concluir o passo ou a tarefa. Hoje o webhook ignora tudo que não é `push` (2).
- [ ] O Golpe Crítico da Fase 10 continua igual, sem contar duas vezes (2).

## Fatia 4: tempo passivo pelo Guardião

- [ ] O cliente desktop reconhece apps, pastas e domínios vinculados e junta visitas próximas numa sessão (3).
- [ ] A classificação roda no computador. Ao Backend só vão tarefa, duração e horário: nem título de janela, nem caminho, nem URL (3).
- [ ] Tempo parado não conta, e sessão com cronômetro ligado não gera outra (3).
- [ ] Teste em Rust das regras e teste com o Riot Vanguard aberto.

## Fatia 5: calendário e documentos

- [ ] Evento vinculado conta como bloco planejado e, com atividade no horário, como bloco feito (5).
- [ ] Palavras novas em documento ou nota vinculada, sem guardar o texto (4).
- [ ] Páginas e flashcards ficam para a Fase 18: aqui só existe a fonte `study` (4).

## Fatia 6: juntar os sinais e aprender

- [ ] Fontes que veem o mesmo trabalho viram uma sugestão só, com confiança e motivo curto (6).
- [ ] Progresso estimado mostrado separado do confirmado (8).
- [ ] Recusas e ajustes calibram vínculos e classificador (9).
- [ ] Regras automáticas ligadas uma a uma, com desfazer (6).

## Fechamento

- [ ] `Backend`, `Frontend` e `Desktop`: testes, lint e build.
- [ ] QA com uma semana de uso real: quantas sugestões foram aceitas, editadas e recusadas por fonte.
- [ ] Tabela da Fase 15 em `REQUISITOS.md` atualizada e ADR-024 "Aceita".
