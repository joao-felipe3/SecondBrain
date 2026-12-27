# ADR-023: Modelo único dos vitais e contratos comuns das Fases 13 e 14

- **Status**: ✅ Aceito
- **Data**: 2026-12-21
- **Domínio**: Backend e Frontend

## 1. Contexto

As Fases 13 (Guardião) e 14 (Vitais) vão andar em paralelo, em branches separadas. Quase todo o código delas é
independente, mas quatro pontos são dos dois lados: a Sanidade, os tipos de intervenção, o snapshot do personagem e a
disputa pela atenção da pessoa. Sem um acordo antes, uma mesma distração poderia cobrar Sanidade duas vezes, e as duas
branches editariam as mesmas listas.

## 2. Decisão

### 2.1 Quatro vitais, de 0 a 100

| Vital            | O que mede                               | O que drena                                                | O que recupera                                | Conversa com                                                           |
| ---------------- | ---------------------------------------- | ---------------------------------------------------------- | --------------------------------------------- | ---------------------------------------------------------------------- |
| **HP**           | Resistência no jogo                      | Prazos vencidos e combate                                  | Tarefas, focos e Recuo ao Acampamento (70%)   | Recebe da Sanidade: crítica, recupera menos por tarefa                 |
| **Energia**      | Combustível do dia, corpo e mente        | Custo das tarefas (RPE, Fase 14)                           | Check-in da manhã, pausa e recuperação        | Recebe da Durabilidade: alta, sobe o teto do dia. Baixa, afeta combate |
| **Sanidade**     | Pressão e estresse                       | Prazos em fúria, interrupções, foco sem pausa e estresse   | Foco e missões concluídos, poção, recuperação | Reduz a recuperação de HP quando crítica                               |
| **Durabilidade** | Manutenção da base (Sono, Comida, Ordem) | Dias ruins na média de 7 dias (dia sem registro não conta) | Manutenção em dia                             | Só dá bônus à Energia; o corte de XP abaixo de 40 é a única penalidade |

Durabilidade e Sanidade nunca causam dano direto no HP. O herói não tem regen de HP por tempo: ele recupera ao agir (+3
por tarefa e +1 por foco completo) e no Recuo. As interações (item 3) são duas e podem ser desligadas: Durabilidade de 80
ou mais soma 10 à Energia do check-in, e a Sanidade crítica (abaixo de 25) reduz a recuperação por tarefa de 3 para 2,
como penalidade do pipeline único.

### 2.2 Energia e Mana são uma barra só

`energy` é a leitura de Energia. Na versão 2 do snapshot, `mana` ficou por compatibilidade como cópia de `energy` (antes
era a média com a Sanidade). A versão 3, no fim da Fase 14, tirou o campo.

### 2.3 Toda mudança tem origem

As origens são `manual`, `app`, `upkeep` e `health` (só na Fase 17). Energia e Sanidade gravam cada mudança em
`vital_events`, com origem, causa e valor resultante. O HP continua no livro-razão e a Durabilidade nos sinais diários:
os dois já guardam de onde a mudança veio, então nada é copiado.

### 2.4 Uma causa cobra uma vez

- **Interrupção de foco: só o `CombatService.interruptCombat` cobra Sanidade**, venha ela do app ou do Guardião. O
  Guardião chama esse método e nunca `drainSanity`. A Fase 14 lê as interrupções em `vital_events` e não cobra de novo.
- A `causeKey` garante a regra: a mesma chave, no mesmo vital, só é aceita uma vez.
- O foco longo sem pausa e o check-in de estresse cobram só no `SanityPressureService`, com uma `causeKey` por etapa e
  por período do dia.
- As penalidades de recompensa seguem o pipeline da Fase 9 (vale a pior, piso ×0,5).

### 2.5 Intervenções: uma lista e uma ordem

- Gatilhos, ações, origens e estados ficam em `intervention-types.ts`. Os das duas fases já estão registrados.
- Os gatilhos novos ainda não são aceitos em regras criadas pela pessoa. A Fase 13 abre os dela quando o cliente
  desktop souber executá-los; `hard-block` nunca vira ação de regra, porque o Carrasco é só opt-in (ADR-019).
- Prioridade na tela: vital crítico → pausa ultradiana → fonte de dopamina → cota de dopamina → os demais, do mais novo
  para o mais antigo.
- Avisos repetidos não se somam: com a fonte de dopamina aberta, não nasce o de distrações seguidas; com um vital
  crítico, não nasce o da pausa ultradiana.
- As intervenções continuam sem punir (ADR-018).
- O aviso de vital crítico nasce em `src/vital-alerts/`, que ouve `vital.changed` (Energia e Sanidade) e
  `game.reward_granted` (HP). O módulo fica fora da gamificação porque a Vigília já depende dela.

### 2.6 O trabalho gasta Energia

- Custo = horas × RPE × 2. O RPE vem da estimativa, que as respostas da pessoa corrigem (`effort_logs`).
- O desconto acontece ao concluir, com a causa `effort`; a resposta acerta só a diferença, com a causa `rpe`.
- O gasto pertence ao dia (`extra.energySpent`). A leitura da pessoa não muda, então a Energia volta a ela na manhã
  seguinte, e uma leitura nova zera o gasto.
- Não é penalidade: vale também no Modo Gentil e não entra no pipeline da Fase 9.

### 2.7 Recuperação e pausa ultradiana

- O relógio do foco vive no navegador, então é ele que percebe a hora da pausa. O servidor cria o aviso, uma vez por
  sequência, e decide os prêmios.
- A pausa só sugere: não para o relógio, não tem som e não cobra quem adia ou deixa passar.
- Os prêmios de Sanidade entram com as causas `recovery` e `break`, com `causeKey`. A Energia das quests sai do gasto do
  dia (`extra.energySpent`), então nunca passa da leitura da pessoa.
- Os avisos dos vitais usam o cartão próprio, com ou sem a Vigília; o cartão dela espera enquanto houver um.
- `src/recovery/` fica fora da gamificação porque também depende da Vigília e da Aventura.

### 2.8 Onde as Fases 13 e 14 se encontram

- A distração vista pelo Guardião chega ao foco por `CombatService.breakByDistraction`, que chama `interruptCombat`. A
  causa é `distraction`, com a mesma `causeKey` da interrupção.
- Só conta a que durou 1 min ou mais e começou no trecho atual de foco, com o app aberto. O
  horário do Guardião não importa: foi a pessoa que começou o foco. Pausa, Escudo e registro da
  pessoa resolvem o que veio antes (`distractionsSettledAt`); o registro manual até 2 min depois é a mesma distração.
- Com um contrato de foco valendo, o aviso de Energia ou Sanidade crítica e o assunto "Contrato de foco" da Torre sugerem
  voltar ao modo Guardião. O app nunca encerra o contrato sozinho: o botão usa a emergência, que já não tem espera nem limite.
- `ContractRewardsService` leva o contrato ao jogo. Cumprido, com o Guardião aberto e sem "deixar passar" nem quebra, rende
  5 XP a cada 30 min, até 20, uma vez por dia. O acerto espera 10 min depois do fim, porque o computador pode avisar
  atrasado, e o que foi pago não é tirado.
- A saída antecipada vira o modificador `contract-exit`: −15% de XP em tarefas e focos por 2 h. É uma penalidade do
  pipeline, então vale só a pior delas, e nenhuma no Modo Gentil ou com as penalidades desligadas.
- "Deixar passar" e quebra só perdem o bônus: a quebra pode ser falha técnica. A emergência não muda nada no jogo.

## 3. Drivers

- Permitir duas branches ao mesmo tempo com poucos conflitos.
- Penalidade única e "por que mudou" dependem de saber a causa.
- Bem-estar acima do bloqueio.

## 4. Detalhes de Aplicação

- Quem muda a Sanidade usa `CharacterService.drainSanity` ou `restoreSanity`, e a origem é obrigatória no tipo.
- `ThreatScannerService` e `RogueliteService` já tinham o seu próprio controle de repetição; só passaram a registrar.
- Eventos anteriores a 21/12/2026 não existem em `vital_events`: o histórico começa aqui.

## 5. Onde no código

- `Backend/src/gamification/rules/vitals.ts`, `schemas/vital-event.schema.ts` e `services/vital-log.service.ts`
- `Backend/src/gamification/rules/character-snapshot.util.ts`
- `Backend/src/gamification/rules/effort.util.ts`, `schemas/effort-log.schema.ts` e `services/effort.service.ts`
- `Backend/src/monitoring/rules/intervention-types.ts`
- `Backend/src/recovery/`, `Frontend/composables/useRecovery.ts` e `Frontend/features/recovery/`
- `Frontend/composables/useMonitoring.ts` e `Frontend/composables/utils/character.ts` (tipos)

## 6. Consequências

- **Positivas**: as duas fases só se encontram na integração final; o painel da Fase 14 já nasce com histórico.
- **Trade-offs**: mais uma gravação a cada mudança de Energia ou Sanidade; quem lia `mana` passa a ler
  `energy` (nenhuma tela a usava).

## 7. Validação

- `Backend/tests/unit/gamification/vitals-contract.spec.ts`: a mesma quebra avisada por dois lados cobra uma vez.
- `Backend/tests/unit/gamification/effort.integration.spec.ts`: desconto, acerto pela resposta e volta no dia seguinte.
- `Backend/tests/unit/recovery/` e `Frontend/tests/unit/recovery.spec.ts`: prêmios, limites, ritmo e a pausa.
- `Backend/tests/unit/monitoring/intervention-types.spec.ts`: prioridade, avisos repetidos e origem.

## 8. ADRs Relacionadas

- [ADR-016](016-invisible-routine-anchors-and-shutdown.md) · [ADR-017](017-phase-10-rpg-combat-and-chronicles.md) ·
  [ADR-018](018-phase-11-assisted-monitoring-and-ema.md) ·
  [ADR-019](019-os-guardian-friendly-default-and-opt-in-executioner.md)
