# Fase 10: o que falta

Atualizado em 13/12/2026, na branch `fix/phase-10-wiring`. O levantamento de 11/12 (commit `3a8a6bb5`) foi resolvido em
grande parte; este documento lista só o que continua aberto e o que mudou de rumo. O histórico está no git e no
[checklist](FASE-10-CHECKLIST.md). Os 54 itens do [REQUISITOS](REQUISITOS.md) estão marcados, com a ressalva do item 51
abaixo.

## 1. Onde a arte está

- O combate é em **pixel art** ([direção](FASE-10-ARTE-DIRECAO.md)); o 3D (Mixamo + Blender) só serve para produzir.
- Herói Aprendiz, goblin, golem, slime e Cavaleiro Vazio aparecem no painel do foco e na tela cheia. Os atores do 3D saem
  de `python scripts/action-sprites/build.py <ator>`, com as configurações em `scripts/action-sprites/actors/`.
- A tela do foco usa folhas próprias (`*-focus-px`), com corpo e cabeça 1,6× maiores e linhas e volume tirados da
  profundidade do render.
- A luta é encenada (`useCombatChoreography.ts`): o dano e o HP continuam vindo do servidor.
- Bancada: `/hero-lab`, em "Palco do combate" (sala inteira, como no painel e tela do foco).

## 2. Falta fazer

### Arte e animação

- [ ] **Roupas por tier, capa e espada curta em pixel art** (item 51). O herói só tem a roupa de aprendiz e a espada de
      treino; as camadas feitas antes são do desenho pintado, que o combate não usa mais.
- [ ] **`gather` e `hide` não aparecem.** A luta some na pausa, e o foco pausado não tem cena própria.
- [ ] O `flee` dos monstros está desenhado, mas nada o usa.
- [ ] O gato (`familiar`) só existe no retrato.
- [ ] A capa do desenho pintado é rígida (vale rever quando for para pixel art).

### Conferir com você

- [ ] Ver a luta num **foco de verdade** (até agora, só no `/hero-lab`).
- [ ] Aprovar o visual dos quatro monstros e o movimento da luta.
- [ ] Medir a fluidez no notebook (Intel HD 520). As folhas são grandes (até 16 mil px de largura).

### Configuração

- [ ] Pôr `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` e `GITHUB_WEBHOOK_SECRET` no `Backend/.env`.

### Nunca testado de verdade

- [ ] Notificação push chegando com o app fechado.
- [ ] Webhook recebendo um `push` real do GitHub.
- [ ] Bardo e geração de inimigo com o Gemini real (gasta crédito: só com o seu ok).

### Licenças e documentos

- [ ] **Paleta ENDESGA 32 sem licença declarada.** A origem é <https://lospec.com/palette-list/endesga-32>; nem a página
      nem os termos do Lospec dão licença. Confirmar com o autor antes de publicar.
- [ ] Atualizar o [FASE-10-PIPELINE-ARTE.md](FASE-10-PIPELINE-ARTE.md), que ainda descreve o desenho pintado.

## 3. Decisões

| #   | Pergunta                                     | Situação                                                                                       |
| --- | -------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| A1  | Animar com os efeitos do Windows desligados? | **Decidido em 13/12:** sim. O "Modo minimalista" desliga.                                      |
| A2  | Quando cada ação aparece?                    | Substituída pela luta encenada.                                                                |
| B1  | Como a Sanidade se recupera?                 | Resolvida no código.                                                                           |
| B2  | O Modo Gentil deve calar o alerta de prazo?  | **Aberta.** Hoje cala. Recomendação: avisar sem tirar Sanidade.                                |
| B3  | Criar inimigos para as tarefas antigas?      | **Aberta.** Hoje só tarefa nova ganha inimigo. Recomendação: sim, com o gerador local, sem IA. |
| C1  | O dragão volta?                              | **Decidido em 13/12:** fica para fase futura; o chefe da Fase 10 é o Cavaleiro Vazio.          |
