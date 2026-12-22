# Fase 13: checklist do Guardião do OS

Branch `feat/phase-13-guardian`, em paralelo com a [Fase 14](FASE-14-CHECKLIST.md). Os números entre parênteses são os
itens da Fase 13 em [REQUISITOS.md](REQUISITOS.md), que tem o texto completo de cada um. As regras de produto estão na
[ADR-019](adr/019-os-guardian-friendly-default-and-opt-in-executioner.md).

## 0. Base comum (feita em 21/12/2026)

Contratos na [ADR-023](adr/023-hero-vitals-and-shared-contracts.md). As duas branches saem do commit desta base.

- [x] Modelo dos vitais, origem das mudanças e `vital_events`.
- [x] Snapshot versão 2, com `mana` só por compatibilidade.
- [x] Tipos, prioridade e repetição das intervenções das duas fases.
- [x] Uma interrupção cobra Sanidade uma vez, venha do app ou do Guardião.
- [x] Rodar `npm run test` no `Backend` com o MongoDB dos testes (267 suítes, 21/12/2026).
- [x] Commit da base na `main`.

## Combinado com a outra branch

- **Desta fase:** cliente desktop, extensão, `Backend/src/monitoring/` e `Frontend/features/monitoring/`.
- **Não mexer:** `Backend/src/gamification/`, `Backend/src/combat/` e ficha do herói. São da Fase 14 até a integração.
- **Nos arquivos dos dois** (`settings.schema.ts`, `settings.defaults.ts`, `update-settings.dto.ts`): um bloco próprio
  "Fase 13", sem reordenar o resto. `schema.d.ts` é gerado: no conflito, gerar de novo.
- Em `REQUISITOS.md`, só a seção da Fase 13.
- Trazer a `main` para a branch ao fim de cada fatia.

## 1. Em paralelo com a Fase 14

### Fatia 1: regras, cotas e sinais no backend

- [x] Fontes de dopamina por categoria e cotas opcionais, guardadas no backend (3, 10, 21).
- [x] Tela para cadastrar as fontes e as cotas (3, 10).
- [x] Aceitar `dopamine-source` e `dopamine-quota` nas regras Se-Então, com `show-intention` e `soft-block` (1).
- [x] Sinais com `source: 'os-guardian'`: categoria, duração e horário. O `ContextSignal` ainda não tem duração (5, 6).
- [x] Conferir que URL e título de janela não chegam ao backend sem opt-in (6).
- [x] Registrar a interrupção no fluxo da Fase 9, ainda sem `combo-breaker` (5).
- [x] Extrair a regra Se-Então pelo chat, com confirmação antes de salvar (1).

### Fatia 2: cliente desktop

- [x] Criar o projeto Tauri e registrar a pasta escolhida na ADR-019 (2).
- [x] Sincronizar regras, cotas e whitelist (as regras de privacidade "não gravar" e "produtivo"). Sem o cliente, o app continua igual (2, 21).
- [x] Detectar a janela ativa a cada 1 s e comparar com as fontes. Logs só no computador (3, 6).
- [ ] Testar com o Riot Vanguard rodando: sem injeção de código e sem matar processo. Em 21/12/2026 o
      cliente rodou com o driver (`vgk`) ativo; falta uma partida aberta, com o `vgc` rodando.
- [x] Decidir se o cliente inicia com o Windows: opção na janela dele, desligada por padrão.

### Fatia 3: extensão de navegador

- [x] Detectar o domínio em Chrome e Edge (4).
- [x] Firefox: fora do escopo. O João não usa (22/12/2026) (4).
- [x] Conversa entre extensão e cliente, com aviso quando um dos dois não estiver ativo (4).

### Fatia 4: modo Guardião

- [x] Tela da intenção com "voltar para a tarefa", "5 minutos e volto" e "deixar passar" (`bypassed`) (7).
- [x] Pausar e editar a whitelist sem atrito; silêncio fora do trabalho e da rotina (8).
- [x] Bloqueio suave no foco e nos intervalos, usando também o `breakBlockedDomains` que já existe (9).
- [x] Contador da cota e aviso perto do limite, sem bloquear (10).
- [x] Relatório semanal sem culpa, com sugestão de regra em 1 clique (11).
- [x] Painel "O que o Guardião fez", lendo `intervention_logs` com `origin: 'os-guardian'` (20).

### Fatia 5: contrato do Carrasco, ainda sem bloqueio duro

- [x] Contrato de foco: desligado por padrão, confirmação explícita e fim sempre definido (12).
- [x] Saída antecipada com espera, frase e limite semanal (14).
- [x] Whitelist fixa e botão de emergência. Pronto e testado **antes** de existir bloqueio duro (18).
- [x] Detectar e registrar quebra de contrato, sem impedir a remoção (17).

## 2. Depois do merge das duas fases

- [x] `combo-breaker` quando a distração quebra um foco: chamar `CombatService.interruptCombat`, nunca `drainSanity` (5).
- [x] Uma distração absorvida pelo Escudo não é cobrada de novo: a do Guardião usa o motivo `guardian`, que respeita o
      Escudo, e a mesma distração registrada à mão até 2 min depois também não cobra.
- [x] Bônus por contrato cumprido e debuff temporário por saída, no pipeline de modificadores, sem perda permanente (16).
      Cumprido: 5 XP a cada 30 min, até 20, uma vez por dia. Saída antecipada: −15% de XP em tarefas e focos por 2 h.
- [x] A distração quebra o foco em qualquer horário, como o bloqueio suave: o horário do Guardião só cala os avisos (5, 8).
- [x] O Bloco Maker com distração vista pelo Guardião não conta como limpo (5).
- [x] Sugerir voltar ao modo Guardião com Energia ou Sanidade críticas (19).

**Só depois de alguns dias de uso real do modo Guardião:**

- [x] Antes do bloqueio duro: congelar no contrato a lista de fontes e a whitelist da pessoa. O que mudar com ele valendo
      só vale no fim.
- [ ] Bloqueio duro: pedir fechamento normal ou minimizar, e domínios pela extensão (13).
- [ ] Escalada no dia, que volta ao padrão no dia seguinte (15).

## 3. Fechamento

- [ ] Testes dos itens 12 a 19, como pede a ADR-019.
- [ ] QA no Windows: foco com Guardião, cota, contrato, saída antecipada, emergência e cliente fechado à força.
- [ ] ADR-019 de "Proposto" para "Aceito" e tabela da Fase 13 atualizada em `REQUISITOS.md`.
