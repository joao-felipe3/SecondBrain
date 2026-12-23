# Fase 15A: checklist do Progresso Automático

Branch `feat/phase-15a-progress`. Os números entre parênteses são os itens da Fase 15 em [REQUISITOS.md](REQUISITOS.md). O formato das
sugestões está na [ADR-024](adr/024-progress-suggestions-and-city-places.md).

Em paralelo com a [base do release](FASE-17-RELEASE-CHECKLIST.md). Rota nova usa `@CurrentUser()` e nunca recebe `:userId`
([ADR-025](adr/025-single-owner-session.md)). A Fatia 4 (Guardião) vem primeiro na fila de merge, porque o release mexe no mesmo cliente.

## Decidido em 22/12/2026

- **GitHub:** construir sobre o webhook que já existe, testar com avisos simulados e ligar de verdade no release, que traz o endereço
  público.
- **Sessão aceita:** conta tempo e progresso e rende metade do XP de foco. Sem moedas, Sanidade, dano nem Aventura.
- **Calendário:** só a rotina do app. Um externo (Google) pode entrar depois, como outra fonte.

## Fatia 1: sugestões e vínculos

- [x] Módulo de progresso com a sugestão da ADR-024, sem repetir a mesma `evidenceKey` (6).
- [x] Aceitar, editar e descartar, passando por tarefas e Pomodoro, sem sobrepor sessões (6).
- [x] Vincular a tarefa a repositório ou branch, pasta, documento, evento e site, à mão (1).
- [x] Um interruptor por fonte, desligado por padrão, dizendo o que coleta (10). Fica em Configurações, Vigília, e só mostra
      as fontes que já funcionam: a do GitHub depende do segredo do webhook.
- [x] Sugestão de vínculo pela IA ao criar ou editar a tarefa, com confirmação (1). Só a pedido, na aba Contexto, e entre lugares que
      o app já conhece.

## Fatia 2: caixa de confirmação

Vem cedo para cada fonte nova já ter onde aparecer.

- [x] Bloco próprio no "Encerrar o dia": aceitar tudo, editar ou descartar com 1 toque (7).
- [x] Funciona também na versão rápida da manhã seguinte, e nunca impede de encerrar (7).
- [x] Sem sugestão, o bloco não aparece (7).

## Fatia 3: GitHub

- [x] Commit ou branch com o ID da tarefa vira progresso sugerido (2).
- [x] Merge do PR sugere concluir o passo ou a tarefa. Hoje o webhook ignora tudo que não é `push` (2).
- [x] O Golpe Crítico da Fase 10 continua igual, sem contar duas vezes (2).

Como a tarefa é achada, nesta ordem: o id no commit, o id na branch, a branch vinculada e, por último, o repositório inteiro (só se for a
única tarefa aberta nele e quem enviou for o dono). Em dúvida entre duas tarefas, o app não pergunta. O commit marca o fim do trabalho: o
começo é estimado em 30 minutos antes, e dá para ajustar.

Para ligar no release: `GITHUB_WEBHOOK_SECRET` no servidor e, no GitHub, um webhook para `/webhooks/github` com os eventos `push` e
`pull_request`. Sem o segredo, o interruptor não aparece nas Configurações.

## Fatia 4: tempo passivo pelo Guardião

- [x] O cliente desktop reconhece apps, pastas e domínios vinculados e junta visitas próximas numa sessão (3).
- [x] A classificação roda no computador. Ao Backend só vão tarefa, duração e horário: nem título de janela, nem caminho, nem URL (3).
- [x] Tempo parado não conta, e sessão com cronômetro ligado não gera outra (3).
- [x] Teste em Rust das regras.
- [ ] Teste com o Riot Vanguard aberto (com a pessoa).

## Fatia 5: calendário e documentos

- [x] Evento vinculado conta como bloco planejado e, com atividade no horário, como bloco feito (5).
- [x] Palavras novas em documento ou nota vinculada, sem guardar o texto (4).
- [x] Páginas e flashcards ficam para a Fase 18: aqui só existe a fonte `study` (4).

## Fatia 6: juntar os sinais e aprender

- [x] Fontes que veem o mesmo trabalho viram uma sugestão só, com confiança e motivo curto (6).
- [x] Progresso estimado mostrado separado do confirmado (8).
- [x] Recusas e ajustes calibram vínculos e classificador (9).
- [x] Regras automáticas ligadas uma a uma, com desfazer (6).

## Fechamento

- [x] `Backend`, `Frontend` e `Desktop`: testes, lint e build.
- [ ] QA com uma semana de uso real: quantas sugestões foram aceitas, editadas e recusadas por fonte.
- [x] Tabela da Fase 15 em `REQUISITOS.md` atualizada, com o QA em aberto.
- [ ] ADR-024 "Aceita", depois do QA.
