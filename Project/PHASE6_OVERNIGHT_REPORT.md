# Fase 6 — relatório da execução noturna

> Roteiro: `Project/OVERNIGHT_FASE6.md`. Pendências que precisam de decisão: `Project/PHASE6_PENDING_DECISIONS.md`.
> Execução de 04/12/2026. As cinco ondas foram implementadas; 22 dos 24 itens estão completos e 2 dependem de decisão.

## Resultado em uma linha

Fundação, personagem, recompensas, consistência e ciclos/loot estão no ar em branches empilhadas, com testes verdes,
build e app subindo. Nada foi enviado. Ficaram 6 pendências de decisão (2 delas seguram itens: 7 e 13).

## Itens

| #   | Item                               | Onda | Situação                                          | Commit principal     |
| --- | ---------------------------------- | :--: | ------------------------------------------------- | -------------------- |
| 1   | Opt-in e pausa                     |  0   | Feito                                             | `fb2195b`, `c633934` |
| 21  | Mapa Octalysis                     |  0   | Feito (White/Black Hat e Left/Right Brain)        | `23410cb`, `daa058a` |
| 22  | White Hat primeiro                 |  0   | Feito (controles nas Ondas A e B)                 | `00e7e3a`            |
| 23  | Recompensa por impacto             |  0   | Feito                                             | `d792299`            |
| 2   | Check-in manual                    |  A   | Feito (saguão e pomodoro; fora deles: P-02)       | `d1b6089`, `42222e2` |
| 3   | Personagem que muda com o check-in |  A   | Feito (Ficha do Aventureiro, sem arte nova)       | `42222e2`            |
| 4   | HP com período de graça            |  A   | Feito                                             | `d1b6089`            |
| 5   | Modo Gentil                        |  A   | Feito                                             | `d1b6089`            |
| 9   | Avatar que evolui com XP           |  A   | Feito (medalha de nível e barras)                 | `42222e2`            |
| 6   | CRUD de recompensas                |  B   | Feito (Configurações → Jogo)                      | `00e7e3a`, `51a9983` |
| 7   | Loja                               |  B   | **Parcial**: pronta, sem entrada no saguão (P-01) | `00e7e3a`, `51a9983` |
| 11  | Recompensa surpresa                |  B   | Feito                                             | `00e7e3a`            |
| 18  | Recompensa variável por faixa      |  B   | Feito (desligada por padrão)                      | `00e7e3a`, `51a9983` |
| 24  | Anti-gaming                        |  B   | Feito (aviso opt-in)                              | `00e7e3a`            |
| 25  | Multiplicador de foco profundo     |  B   | Feito                                             | `00e7e3a`            |
| 8   | Conquistas                         |  C   | Feito                                             | `c19fc64`, `13385f1` |
| 10  | Missões e streaks                  |  C   | Feito (ligação com a folha do balcão: P-04)       | `c19fc64`, `13385f1` |
| 19  | Congelar streak                    |  C   | Feito                                             | `c19fc64`            |
| 20  | Modo vitórias pequenas             |  C   | Feito                                             | `c19fc64`, `13385f1` |
| 13  | Encerrar ciclo                     |  D   | **Parcial**: o projeto não muda (P-05)            | `4fd97bf`, `b4957d2` |
| 14  | Relatório de legado                |  D   | Feito (por regras)                                | `4fd97bf`            |
| 15  | Preservar XP no ciclo              |  D   | Feito                                             | `4fd97bf`            |
| 16  | Loot de conhecimento               |  D   | Feito (vira modelo; animação religada)            | `4fd97bf`, `b4957d2` |
| 17  | Lista de loot                      |  D   | Feito (Configurações → Jogo; saguão: P-06)        | `4fd97bf`, `b4957d2` |
| 12  | ~~Login~~                          |  —   | Fora da fase (decisão de 04/12)                   | —                    |

Nenhum item ficou pulado por problema técnico.

## Testes, builds e subida do app

|                   | Antes                     | Depois                    |
| ----------------- | ------------------------- | ------------------------- |
| Backend (Jest)    | 147 suítes, 1334 testes   | 161 suítes, 1545 testes   |
| Frontend (Vitest) | 105 arquivos, 1203 testes | 110 arquivos, 1271 testes |

- `npx tsc --noEmit` (Backend): limpo. ESLint limpo nos arquivos tocados.
- `npx vue-tsc --noEmit` (Frontend): nenhum erro novo nos arquivos tocados (os erros que aparecem em
  `GuildReceptionDesk.vue`, `GuildNpcSpeechBubble.vue` e `CompletionFeedbackModal.vue` já existiam: comparações de
  status antigas e índice possivelmente indefinido).
- `npx nuxt build`: saída 0 ao fechar cada onda.
- App inteiro subindo contra `mongodb-memory-server` (chaves do Gemini falsas, `NODE_ENV=test`) ao fechar cada onda,
  com chamadas reais às rotas novas: concluir uma tarefa rendeu XP; pausado, não rendeu; check-in com limite de uma
  hora (429); recompensa recusada sem saldo e comprada com saldo; modo vitórias pequenas recusando 12 h e aceitando
  24 h; loot virando modelo; ciclo recusado para projeto inexistente.
- Pontos de regra testados com quebras propositais (mutantes); os que sobreviveram ganharam teste, menos dois
  equivalentes (prazo do próprio dia no HP e arredondamento sem efeito com a tabela atual).

## Branches (na ordem) e como enviar

`docs/phase6-plan` → `feat/phase6-wave-0` → `feat/phase6-wave-a` → `feat/phase6-wave-b` → `feat/phase6-wave-c` →
`feat/phase6-wave-d` (cada uma parte da anterior; a última tem tudo, inclusive estes documentos).

Lembrete da Fase 5: PRs empilhados acabaram mergeados uns nos outros, e não na `main`. O caminho mais simples é um PR
só, da última branch para a `main`:

```bash
git push -u origin feat/phase6-wave-d
gh pr create --base main --head feat/phase6-wave-d --title "Fase 6: gamificação essencial (ondas 0 a D)"
```

Se preferir revisar onda por onda: envie todas as branches, abra o PR de `docs/phase6-plan` para a `main`, e os
seguintes cada um com `--base` na branch anterior; depois de cada merge, troque a base do próximo para a `main`
(`gh pr edit <n> --base main`) antes de mergear.

## O que testar à mão (ninguém viu a interface)

1. **Ficha (saguão → clicar na folha "Missões do Dia" do balcão):** nível na medalha, barras de XP e vida, moedas,
   estado do dia, check-in, missões do dia e da semana, conquistas, "Últimos registros". Olhe também no celular.
2. **Subida de nível e avisos:** concluir tarefas até subir de nível (pergaminho e sino); missão cumprida e conquista
   nova também avisam.
3. **Check-in:** marcar no balcão e no painel do pomodoro; tentar de novo na mesma hora (deve dizer quanto falta).
4. **HP:** com a graça curta (Configurações → Jogo → 12 h), ficar um dia sem ação e abrir a ficha no dia seguinte;
   ligar o modo Gentil e conferir que nada mais é perdido.
5. **Pausa:** pausar o jogo, concluir uma tarefa (não rende), despausar (nada do período é cobrado).
6. **Recompensas:** Configurações → Jogo → Minhas recompensas (cadastrar, editar, desativar, apagar). A loja ainda não
   tem entrada (P-01).
7. **Sorte e foco profundo:** faixa "Alta" nas configurações; a ficha passa a avisar que a sorte está ligada; algumas
   conclusões rendem bônus com aviso. Tarefa com 3+ pomodoros mostra "Foco profundo" nos registros.
8. **Ruído:** ligar "Avisar quando o dia virar ruído", concluir 4+ tarefas triviais; a ficha sugere uma tarefa
   profunda com "Encarar agora".
9. **Streak e congelamento:** a ficha mostra os dias seguidos e os congelamentos do mês; um dia sem ação gasta um.
10. **Vitórias pequenas:** aparece depois de 3 dias sem concluir nada (24, 48 ou 72 h); as missões viram fáceis.
11. **Ciclo:** capa do livro de um projeto → "Encerrar o ciclo deste projeto" → ver o legado → reabrir.
12. **Loot:** concluir uma tarefa de dificuldade 3+ (ou de marco): aparece a oferta com os passos do checklist;
    guardar mostra a chuva de moedas; Configurações → Jogo → Biblioteca de loot (buscar, etiqueta, "Usar numa tarefa
    nova"). O loot também aparece nos modelos de tarefa.
13. **"Como o jogo funciona"** (Configurações → Jogo): mecânicas, chapéus, lado do cérebro e a tabela das regras.

## Pendências (resumo)

Seis pendências em `PHASE6_PENDING_DECISIONS.md`, cada uma com opções, recomendação e o que já está pronto. As três
que mais travam:

1. **P-01: onde fica a loja no saguão.** Sem ela, não dá para comprar pela tela (item 7).
2. **P-05: o que acontece com o projeto ao encerrar o ciclo.** Hoje o projeto e as tarefas não mudam (item 13).
3. **P-03: trazer o XP das tarefas antigas.** Hoje todo mundo começa no nível 1; a migração está pronta e não foi
   rodada.

As outras: P-02 (check-in fora do saguão), P-04 (folha do balcão × missões do jogo) e P-06 (lugar da biblioteca de
loot). Os números de balanceamento estão na tabela "Valores provisórios" do mesmo arquivo.

## Problemas técnicos encontrados (resolvidos)

- Um `prettier --write` em pastas inteiras reformatou 11 arquivos alheios no Frontend; restaurei só esses antes do
  commit (nenhum entrou).
- O ts-node em modo `transpile-only` não emite os metadados do `@Prop` (erro de tipo ambíguo no esquema do pomodoro);
  a subida de teste passou a usar o ts-node completo. Nada mudou no código.
- Um bug pego pelos testes: com o jogo pausado, dias com ação contavam como "protegidos" no streak. Corrigido antes do
  commit.
- Missões e conquistas pagas na leitura do snapshot apagavam o "último ganho" (e o aviso de bônus surpresa); o último
  ganho agora só registra tarefas e focos.

## Chamadas reais ao Gemini

**Zero.** Nenhum teste nem comando chamou o Gemini; o app subiu com chaves falsas e `NODE_ENV=test`. Nenhuma regra da
economia usa IA.
