# Plano de implementação — Fase 6 (Gamificação Essencial)

> **Criado em:** 04/12/2026
> **Requisitos:** `REQUISITOS.md`, seção "Fase 6" (25 itens)
> **Estado (04/12/2026):** onda 1 (o laço de XP de verdade) implementada e testada; falta o QA visual dela. As demais ondas estão só planejadas.

## 1. Decisões já tomadas

| Tema                 | Decisão                                                                                                                                                                                                                    |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Divisão da entrega   | Em **ondas**: 1 (o herói evolui com o trabalho real), 2 (recompensas e conquistas), 3 (missões e sequências), 4 (penalidades gentis e opt-in).                                                                             |
| Dono do XP           | Por `userId`. As tarefas não têm dono (não há login), então o XP de tarefa vai para `default-user`, o mesmo usuário padrão do plano do dia e da captura rápida. As sessões de pomodoro já trazem o `userId` de quem focou. |
| Onde o XP é contado  | **No servidor**, por ouvintes de evento (`task.completed` e `pomodoro.session_logged`). O cliente só lê e não consegue inflar o XP. É o desenho que a Fase 7 (#2) prevê para a gamificação.                                  |
| XP em dobro          | Um **livro de XP** com índice único `{userId, source, sourceId}`. Repetir a mesma origem não soma de novo (a fila de reenvio do pomodoro pode mandar a mesma sessão duas vezes).                                            |
| Quanto vale          | Tarefa concluída: o `experience` dela (prioridade·2 + dificuldade·5), no mínimo 10. Foco concluído: 10. Sprint concluído: 5. Intervalos e sessões interrompidas: 0. Tudo em `XP_RULES` (`player.levels.ts`).            |
| Curva de nível       | `100 · nível^1.35` por nível, igual nos dois lados. Um teste no Backend e outro no Frontend conferem a mesma tabela.                                                                                                        |
| Sem servidor         | O herói fica com o último valor conhecido. Equipar e fazer check-in continuam funcionando só no navegador, sem desfazer.                                                                                                     |
| Saúde e bem-estar    | Peso, energia e exercício (o "corpo vivo" do herói) continuam **só no `localStorage`**. Nada disso vai para o servidor nem rende XP.                                                                                         |

## 2. Onda 1 — O herói evolui com o trabalho real (itens 2, 3 e 9)

**Backend** (`Backend/src/player/`):

- [x] Coleções `players` (XP total, humor, equipamento), `player_xp` (o livro de XP) e `player_checkins` (histórico de humor, base das sequências da onda 3).
- [x] `PlayerService.award`: grava primeiro no livro; chave duplicada significa "já contou". Só depois soma no total.
- [x] `PlayerEventsListener`: ouve `task.completed` e `pomodoro.session_logged`. `PomodoroService.create` passou a emitir esse evento. Uma falha no ouvinte só vai para o log e nunca quebra a conclusão da tarefa.
- [x] Rotas: `GET /player/:userId` (nível, XP do nível, total, humor, equipamento e os 5 últimos ganhos), `POST /player/:userId/checkin`, `PATCH /player/:userId/equipped` (texto equipa, `null` tira).
- [x] Testes: unidade (curva, regras, idempotência, ouvinte, DTOs) e e2e com Mongo em memória (concluir tarefa rende XP uma vez; a mesma sessão enviada duas vezes conta uma vez; check-in; equipamento).

**Frontend:**

- [x] `stores/player.ts` lê o servidor no carregamento do app (um passo a mais no splash). Depois de concluir uma tarefa (quadro ou calendário) ou de enviar uma sessão de pomodoro, lê de novo até o XP chegar e avisa "+N XP · nome". Subir de nível toca a animação e avisa.
- [x] Ficha do herói: "Como foi agora?" com três selos (Produtivo, Neutro, Distração); o humor muda o semblante do herói na hora. Também mostra os últimos ganhos e o XP total.
- [x] Medalhão do estandarte: um selo "?" discreto quando não houve check-in hoje.
- [x] O balcão de recepção mostra o mesmo XP total do herói (antes contava 100 por tarefa concluída na tela).
- [x] A URL de inspeção (`?heroLevel=`, `?heroEquip=`, `?heroMood=`) continua valendo por cima do servidor.
- [ ] QA visual: concluir tarefa e foco com o servidor no ar, subir de nível, check-in "Distração", equipar e recarregar.

## 3. Próximas ondas (planejadas)

| Onda | Itens            | Ideia                                                                                                                                |
| ---- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 2    | 6, 7, 8, 11      | Moedas no mesmo livro (outra `source`), recompensas criadas pelo usuário, loja, conquistas a partir do livro e do histórico.       |
| 3    | 10               | Missões diárias e semanais e sequências, a partir de `player_checkins` e do livro, sem obrigatoriedade.                              |
| 4    | 1, 4, 5 e o resto | Opt-in e pausa da gamificação, HP só depois do período de graça, modo "Gentil" sem punição, anti-trapaça (#23).                    |

## 4. Perguntas em aberto

- Com login (#12), o XP de tarefa sai de `default-user` e vai para o dono da tarefa. Até lá, quem trocar o `userId` no `localStorage` vê o XP de pomodoro no próprio herói e o de tarefa em `default-user`.
- Os itens equipáveis ainda são todos os do manifesto da arte. O inventário (o que o jogador tem) chega com a loja da onda 2.
