# Fase 16: checklist

Requisitos: [REQUISITOS.md](REQUISITOS.md), Fase 16. O número entre parênteses é o do item. A revisão de 23/12/2026, que trocou o
serviço em Python por um aprendizado simples (itens 15, 19 e 20), vale aqui.

## Decisões

| Pergunta                            | Decisão                                                                           | Situação               |
| ----------------------------------- | --------------------------------------------------------------------------------- | ---------------------- |
| Onde rodam os trabalhos em 2º plano | No MongoDB, sem Redis ([ADR-033](adr/033-background-jobs-and-app-changes.md))     | Decidida em 24/12/2026 |
| O que entra na memória              | Sugestão: tarefas concluídas e Descarga, desligada até a pessoa ligar, sem diário | Em aberto              |
| O plano da noite aplica ou propõe   | Sugestão: só propõe, e a pessoa aceita de manhã                                   | Em aberto              |

## 1. Base segura

- [x] Fila no MongoDB, com novas tentativas, espera crescente e desistência guardada (3).
- [x] Repetir um trabalho não duplica o efeito, nem se o processo cair no meio (6).
- [x] Lista do que o app mudou, com o motivo e "Desfazer" (7).
- [x] Toda resposta da IA conferida antes de virar dado ou tela (4, 24).
- [x] A IA não grava nada: só o domínio muda o estado (22).
- [x] Cada mudança guarda a versão da regra e os números usados (27, em parte: falta repetir uma geração, na parte 3).

## 2. O que ajuda quando você trava?

- [ ] Escolha entre passo pequeno, prévia de 2 minutos e WOOP, que aprende com o "Ajudou?" (14, 15, 16, 19).
- [ ] Placar visível, menos peso ao antigo, zerar, e desligar se não superar a escolha fixa (17, 20).

## 3. Plano da noite

Depende do item 42 da Fase 17: hoje a distribuição do dia fica salva só no navegador.

- [ ] Montar o dia seguinte em segundo plano, com no máximo 3 focos e o motivo de cada um (1, 2, 5).
- [ ] Contexto mínimo para a IA e o registro do que ela recebeu (23).
- [ ] A mesma entrada gera o mesmo plano, e dá para comparar e voltar (26, 27).

## 4. Memória

- [ ] Indexar tarefas concluídas e a Descarga pela fila, e refazer quando o modelo mudar (8, 9, 13).
- [ ] Busca por sentido e por palavras, e uso no chat do projeto com poucos trechos (10, 11, 12).
- [ ] Ligações entre projetos e tarefas no contexto (25).
- [ ] Notas livres, quando a Fase 17B existir.

## 5. Dificuldade na medida

Depois de algumas semanas de uso real.

- [ ] Ajustar desafio e metas pelo histórico (18).
- [ ] Corrigir com "foi fácil" ou "foi difícil" (21).
