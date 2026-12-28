# Pendências de QA e Uso Real — Fases 13 a 16

Consolidado em 27/12/2026 a partir de `FASE-13-CHECKLIST.md`, `FASE-14-CHECKLIST.md`, `FASE-15A-CHECKLIST.md`,
`FASE-15B-CHECKLIST.md` e `FASE-16-CHECKLIST.md` (os arquivos originais foram removidos; o histórico completo segue no git).

## Fase 13 — Guardião do OS

- [ ] Testar com o Riot Vanguard rodando: sem injeção de código e sem matar processo. Em 21/12/2026 o cliente rodou com o driver (`vgk`) ativo; falta uma partida aberta, com o `vgc` rodando.
- [x] Bloqueio duro: pedir fechamento normal (`WM_CLOSE`) ou minimizar, e domínios sem bypass pela extensão (13). Feito em 28/12/2026.
- [x] Escalada no dia (`aviso → bloqueio suave → bloqueio duro`), que volta ao padrão no dia seguinte e aceita emergência (15). Feito em 28/12/2026.
- [x] Testes automatizados dos itens 12 a 19, como pede a ADR-019 (Backend, Desktop Rust, Extensão e Frontend). Feito em 28/12/2026.
- [ ] QA no Windows: foco com Guardião, cota, contrato (bloqueio duro), escalada no dia, saída antecipada, emergência e cliente fechado à força.
- [ ] ADR-019 de "Proposto" para "Aceito" após o QA no Windows (`REQUISITOS.md` já atualizado para 21/21 no código).

## Fase 14 — Vitais do Herói

- [ ] QA da Fatia 1 com dados reais. O histórico de Energia e Sanidade começa com a base comum.
- [ ] QA da Fatia 2 com dados reais. Os modos só aparecem depois de 3 manhãs registradas.
- [ ] QA da Fatia 3 com dados reais.
- [ ] QA da Fatia 4 com dados reais.
- [ ] QA da Fatia 5 com dados reais.
- [ ] QA: dia bom, dia ruim, dia sem check-in, Modo Gentil, gamificação pausada e desligada.
- [ ] QA com o Guardião aberto no Windows: distração real de 1 min ou mais no foco, e contrato com Energia crítica.
- [ ] Tabela da Fase 14 atualizada em `REQUISITOS.md`.

## Fase 15A — Progresso Automático

- [ ] Teste com o Riot Vanguard aberto (com a pessoa).
- [ ] QA com uma semana de uso real: quantas sugestões foram aceitas, editadas e recusadas por fonte.
- [ ] ADR-024 "Aceita", depois do QA.

## Fase 15B — Espelho, Carga e Plano Pessoal

- [ ] Semanas pesadas e médias, e dias de recuperação, junto dos Blocos Maker e das Quests de Recuperação (22).
- [ ] `Backend` e `Frontend`: testes, lint e build.
- [ ] QA com uso real: a conversa ajuda ou incomoda? Quantas foram puladas?

## Fase 16 — Contexto Ligado e Aprendizado

- [ ] Usar mais do que a resposta "Ajudou", como concluir no dia ou adiar de novo (16): decidir depois de algumas semanas de uso.
- [ ] Notas livres, quando a Fase 17B existir.
- [ ] Ajustar desafio e metas pelo histórico (18).
- [ ] Corrigir com "foi fácil" ou "foi difícil" (21).
