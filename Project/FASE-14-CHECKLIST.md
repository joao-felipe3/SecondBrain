# Fase 14: checklist dos Vitais do Herói

Branch `feat/phase-14-vitals`, em paralelo com a [Fase 13](FASE-13-CHECKLIST.md). Os números entre parênteses são os
itens da Fase 14 em [REQUISITOS.md](REQUISITOS.md), que tem o texto completo de cada um.

## 0. Base comum (feita em 21/12/2026)

Contratos na [ADR-023](adr/023-hero-vitals-and-shared-contracts.md). As duas branches saem do commit desta base.

- [x] Modelo dos vitais, origem das mudanças e `vital_events`.
- [x] Snapshot versão 2, com `mana` só por compatibilidade.
- [x] Tipos, prioridade e repetição das intervenções das duas fases.
- [x] Uma interrupção cobra Sanidade uma vez, venha do app ou do Guardião.
- [x] Rodar `npm run test` no `Backend` com o MongoDB dos testes (267 suítes, 21/12/2026).
- [x] Commit da base na `main`.

## Combinado com a outra branch

- **Desta fase:** `Backend/src/gamification/`, `Backend/src/combat/`, ficha do herói e HUD.
- **Não mexer:** `Backend/src/monitoring/` e `Frontend/features/monitoring/`. São da Fase 13; para criar um aviso, chamar
  `InterventionEngineService.createIntervention` com `origin: 'vitals'`.
- **Nos arquivos dos dois** (`settings.schema.ts`, `settings.defaults.ts`, `update-settings.dto.ts`): um bloco próprio
  "Fase 14", sem reordenar o resto. `schema.d.ts` é gerado: no conflito, gerar de novo.
- Em `REQUISITOS.md`, só a seção da Fase 14.
- Trazer a `main` para a branch ao fim de cada fatia.

**Antes de começar:** fechar o QA da Aventura ([FASE-10-PENDENCIAS.md](FASE-10-PENDENCIAS.md)), que passa por combate e
personagem, para não confundir a origem dos bugs.

## 1. Em paralelo com a Fase 13

### Fatia 1: painel dos vitais

- [x] Leitura única dos quatro vitais, com tendência de 7 dias: `GET /character/:userId/vitals` (5).
- [x] "Por que mudou": juntar `vital_events`, livro-razão (HP) e sinais de Durabilidade (4, 5).
- [x] Painel na ficha do herói (tecla C, aba Vitais) e barras no cabeçalho do salão (5).
- [x] HP com as regras que já existem e Durabilidade com os três pilares (14, 15). O efeito deles no regen e no teto de
      Energia é a Fatia 2 (3).
- [x] "Mente Límpida" e "Névoa Mental" na barra de Energia: dão nome ao efeito que o combate já aplica (6).
- [x] Reação visual do herói ferido (6): curativos no retrato (ficha e medalhão), machucado com a Vida abaixo de 50% e
      ferido abaixo de 25%. O Modo Gentil para no machucado. A pixel art da Aventura fica de fora.
- [x] Herói cansado (6): com a Energia abaixo de 40, o corte da "Névoa Mental", o rosto fica abatido em todos os visuais e
      a ficha diz "Cansado". Usa a arte do ferido, sem arte nova.
- [ ] QA da Fatia 1 com dados reais. O histórico de Energia e Sanidade começa com a base comum.

### Fatia 2: Energia do dia

- [x] Orçamento a partir do check-in de sono e disposição, com o slider manual como atalho (8).
- [x] Modos "Berserk" (120%) e "Survival" (60%), com limiares configuráveis (9).
- [x] Rested XP: dormir bem dá bônus; dormir mal não tira XP (10).
- [x] Interações entre vitais: teto de Energia pela Durabilidade e recuperação de HP pela Sanidade (3, 14, 15).
- [ ] QA da Fatia 2 com dados reais. Os modos só aparecem depois de 3 manhãs registradas.

Decisões do João (21/12/2026), com os números em `Backend/src/gamification/rules/day-energy.util.ts`:

- **Orçamento:** 40% sono (85, 60 ou 30) e 60% disposição (90, 60 ou 30). A primeira leitura do dia define o modo.
- **Modos:** 15 pontos acima ou abaixo da média das últimas 7 manhãs. Abaixo de 40 é sempre Survival; Berserk pede 60.
- **Efeito:** só a capacidade de hoje. O Survival entra sozinho e pode ser dispensado; o Berserk é uma oferta.
- **HP:** sem regen por tempo. Com a Sanidade crítica, a tarefa devolve 2 de HP em vez de 3.

Escolha de implementação, a confirmar no QA: Durabilidade de 80 ou mais soma 10 à Energia do check-in (o teto vai de 88
para 98).

### Fatia 3: Sanidade

- [x] Drenar por sessão longa sem pausa e por check-in opcional de estresse, com `causeKey` (13).
- [x] Contar prazos e interrupções lendo `vital_events`, **sem cobrar de novo**: as duas causas já drenam (13).
- [x] Avisos leves de vital crítico (`vital-critical`), respeitando o Modo Gentil (7).
- [ ] QA da Fatia 3 com dados reais.

Escolhas de implementação, a confirmar no QA (números em `Backend/src/gamification/rules/sanity-pressure.util.ts`):

- **Foco sem pausa:** passou de 90 min (configurável), −5 de Sanidade; depois, −5 a cada 30 min, até −15 por sequência.
  Uma pausa de 3 min já zera a conta.
- **Estresse:** calma +5, normal 0, alta −10. Uma resposta por período de 6 h.
- **Avisos:** um por dia para Vida, Energia e Sanidade. No Modo Gentil, a Vida não avisa. A Durabilidade fica com o aviso
  da armadura avariada.
- **Onde aparece:** num cartão próprio (`VitalAlertCard.vue`), com ou sem a Vigília. Desde a Fatia 5, Energia e Sanidade
  usam a ação `suggest-recovery`, que abre as Quests de Recuperação; a Vida segue com `gentle-nudge`.

### Fatia 4: RPE e custo

- [x] Perguntar o RPE (1 a 10) depois da tarefa (16).
- [x] Estimar o custo por tipo, tag, horário e duração, e corrigir com o feedback da pessoa (17, 18, 19).
- [x] Reservar Energia ao agendar, somando o custo da rotina, e mostrar se o dia "cabe" (11).
- [x] Em "Survival" ou Sanidade crítica, sugerir manutenção no lugar de missões pesadas (12).
- [ ] QA da Fatia 4 com dados reais.

Decisões do João (22/12/2026), com os números em `Backend/src/gamification/rules/effort.util.ts`:

- **Custo em Energia = horas × RPE × 2.** RPE inicial: fácil 3, média 5, difícil 7, manutenção 2.
- **Aprendizado:** as respostas corrigem a estimativa por etiqueta, período do dia (blocos de 6 h) e duração. Três
  respostas parecidas pesam metade. "Mais leve" e "mais pesada" contam como uma resposta.
- **Quando desconta:** ao concluir, pela estimativa; a resposta acerta a diferença. Só conta o tempo de hoje.
- **Dia leve (Survival ou Sanidade crítica):** missões difíceis ou de RPE 7 ou mais saem das sugestões e entram
  manutenção e missões leves. As que vencem hoje ou já atrasaram ficam, marcadas como pesadas. Nada é bloqueado.
- **Pergunta do RPE:** missões de 25 min ou mais, até 5 por dia, com opção de desligar.

Escolhas de implementação, a confirmar no QA:

- O gasto vale só no dia: na manhã seguinte a Energia volta à última leitura. Uma leitura nova zera o gasto.
- Tarefa sem foco registrado hoje só gasta Energia se a pessoa responder o RPE (vale o tempo planejado).
- O desconto vale também no Modo Gentil: ele mostra o estado da pessoa, não é penalidade.
- Tarefas de manutenção não geram pergunta. Sem etiqueta, a tarefa aprende pelo projeto.
- Em dias futuros, a Energia comparada é a média das últimas manhãs, marcada como estimada.
- Na placa do `/day`, a linha de Energia ocupa o lugar de "Acordado" (e o de "Folga", nos dias de modo).

### Fatia 5: recuperação e ritmo ultradiano

- [x] Quests de Recuperação guiadas: caminhada e suspiro fisiológico de 2 min (20, 21).
- [x] Recompensas que restauram Energia e Sanidade ou dão poções (22).
- [x] Aprender o ritmo pelas sessões e sugerir pausa por volta de 80 min (`ultradian-break`) (23, 24).
- [x] Mensagem narrativa com adiar e deixar passar; bônus por respeitar a pausa (25, 26).
- [ ] QA da Fatia 5 com dados reais.

Decisões do João (22/12/2026), com os números em `Backend/src/recovery/`:

- **Suspiro fisiológico (2 min):** +8 de Sanidade e +3 de Energia. **Caminhada (10 min):** +12 e +8. Cada uma dá 5 XP e
  1 erva (3 ervas viram uma poção). A Energia só devolve o que foi gasto no dia.
- **Limite:** 3 quests com prêmio por dia, com 1 h entre elas.
- **Pausa por volta de 80 min de foco**, também no Bloco Maker, sem som e sem parar o relógio sozinha. "Pausar agora"
  para o relógio e não conta como interrupção. Respeitar dá +5 de Sanidade e 5 XP; adiar ou deixar passar não custa.
- **Ritmo:** com 10 sequências longas, o app ajusta os 80 min, entre 60 e 90. A pessoa pode fixar um valor.
- **Sanidade crítica:** a Quest de Recuperação abre o Plano do Dia, antes das missões leves. Nada é bloqueado.

Escolhas de implementação, a confirmar no QA:

- Fora do limite, a quest não dá nada, nem Sanidade e Energia.
- Sequência longa é a de 45 min ou mais. O ritmo é a mediana delas; as que tiveram interrupção ou estresse alto depois
  pesam em dobro.
- O bônus da pausa pede um aviso naquela sequência e 3 min parados, mesmo que a pessoa pause por outro botão.
- O aviso de Vida continua só com "Entendido". Com um vital crítico aberto, o da pausa não aparece.
- Começar uma quest com o foco correndo pausa o relógio. A caminhada segue com a janela fechada.

## 2. Depois do merge das duas fases

- [x] Uma distração pega pelo Guardião no meio do foco: a Sanidade cai uma vez, e o painel mostra o motivo (13).
- [x] Guardião e pausa ultradiana ao mesmo tempo: aparece a pausa primeiro (24).
- [x] Expor "Energia ou Sanidade críticas" para a salvaguarda do Carrasco (item 19 da Fase 13).

## 3. Fechamento

- [x] Remover `mana` do snapshot (versão 3) e dos tipos do Frontend (2).
- [ ] QA: dia bom, dia ruim, dia sem check-in, Modo Gentil, gamificação pausada e desligada.
- [ ] QA com o Guardião aberto no Windows: distração real de 1 min ou mais no foco, e contrato com Energia crítica.
- [ ] Tabela da Fase 14 atualizada em `REQUISITOS.md`.
