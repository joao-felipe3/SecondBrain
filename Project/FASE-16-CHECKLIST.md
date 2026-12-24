# Fase 16: checklist

Requisitos: [REQUISITOS.md](REQUISITOS.md), Fase 16. O número entre parênteses é o do item. A revisão de 23/12/2026, que trocou o
serviço em Python por um aprendizado simples (itens 15, 19 e 20), vale aqui.

## Decisões

| Pergunta                            | Decisão                                                                                                     | Situação               |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------- | ---------------------- |
| Onde rodam os trabalhos em 2º plano | No MongoDB, sem Redis ([ADR-033](adr/033-background-jobs-and-app-changes.md))                               | Decidida em 24/12/2026 |
| O que entra na memória              | Tarefas concluídas e Descarga, desligada até a pessoa ligar ([ADR-035](adr/035-memory-of-what-was-done.md)) | Decidida em 24/12/2026 |
| O plano da noite aplica ou propõe   | Só propõe, e a pessoa aceita de manhã ([ADR-036](adr/036-night-plan.md))                                    | Decidida em 24/12/2026 |
| De onde vêm as ligações             | Do que já está registrado, sem grafo à parte ([ADR-037](adr/037-linked-context.md))                         | Decidida em 24/12/2026 |

## 1. Base segura

- [x] Fila no MongoDB, com novas tentativas, espera crescente e desistência guardada (3).
- [x] Repetir um trabalho não duplica o efeito, nem se o processo cair no meio (6).
- [x] Lista do que o app mudou, com o motivo e "Desfazer" (7).
- [x] Toda resposta da IA conferida antes de virar dado ou tela (4, 24).
- [x] A IA não grava nada: só o domínio muda o estado (22).
- [x] Cada mudança guarda a versão da regra e os números usados (27).

## 2. O que ajuda quando você trava?

Decisão em [ADR-034](adr/034-learning-what-helps-to-start.md).

- [x] Guardar a situação, o jeito destacado, o escolhido e se ajudou (14).
- [x] Destacar passo minúsculo, prévia de 2 minutos ou WOOP, aprendendo com o "Ajudou?" (15, 19).
- [x] Placar visível, menos peso ao antigo, zerar, desligar, e voltar à ordem fixa se não superá-la (17, 20).
- [ ] Usar mais do que a resposta "Ajudou", como concluir no dia ou adiar de novo (16): decidir depois de algumas semanas de uso.

## 3. Plano da noite

Decisão em [ADR-036](adr/036-night-plan.md).
O item 42 da Fase 17, de que esta parte dependia, entrou em 24/12/2026: a distribuição do dia já fica no servidor.

- [x] Montar o dia em segundo plano, com no máximo 3 focos, o motivo e a Energia de cada um (1, 2, 5).
- [x] Contexto mínimo para a IA e o registro do que ela recebeu (23).
- [x] A mesma entrada gera o mesmo plano, e dá para comparar e voltar (26, 27).

## 4. Memória

Decisão em [ADR-035](adr/035-memory-of-what-was-done.md).

- [x] Indexar tarefas concluídas e a Descarga pela fila, e refazer quando o modelo mudar (8, 9, 13).
- [x] Busca por sentido e por palavras, e uso no chat do projeto com poucos trechos (10, 11, 12).
- [x] Ligações entre projetos e tarefas no contexto (25), em [ADR-037](adr/037-linked-context.md).
- [ ] Notas livres, quando a Fase 17B existir.

## 5. Dificuldade na medida

Depois de algumas semanas de uso real.

- [ ] Ajustar desafio e metas pelo histórico (18).
- [ ] Corrigir com "foi fácil" ou "foi difícil" (21).
