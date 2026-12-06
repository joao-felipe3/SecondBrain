# ADR-015: Ator do herói (estados e reações) e palco para a Fase 10

## Contexto

O herói da ficha era uma pintura por tier. Só o aprendiz sem itens tinha o "corpo vivo", um boneco 2D com ossos
(`fixo`, `tronco`, `cabeca`) tocado pelo player do saguão. Isso travava três coisas:

- Equipar qualquer item desligava o boneco, porque os itens são recortes parados.
- Nada no app mexia no herói: concluir tarefa, subir de nível ou iniciar um foco não tinham efeito nele.
- Não havia onde encaixar a Fase 10 (tela de foco com o herói em missão, goblin, slime, FSM de combate
  `IDLE/CHARGING/FLOW_STATE/INTERRUPTED` via WebSocket).

## Decisão

1. **O ator separa "o que aconteceu" de "como o herói reage".** `features/hero/composables/heroActor.ts` (puro) define
   os estados que duram (`idle`, `focus`, `tired`, `energized`), as reações de uma vez só (`task-done`, `focus-done`,
   `level-up`, `cheer`) e a tabela reação → gesto do boneco. `stores/heroActor.ts` é o único ponto de entrada:
   quem sabe o que houve chama `react()` ou `setFocusing()`. O desenho (`HeroAvatar`) só lê.
2. **As reações vêm do que o app já sabe.** `useHeroReactions` (montado em `app.vue`) observa o nível novo, os ganhos
   novos do razão (a primeira leitura do servidor só marca o que já existia) e o pomodoro em foco. Não há evento novo.
3. **O boneco é montado no navegador, sem refazer a arte.** `prepareHeroPuppet` roda sobre o `puppet.json` já
   carregado: cada item equipado vira um quadrilátero preso a um osso (manto e espada no `tronco`, o gato no `fixo`),
   na mesma tela de 1024×1536, e entra entre a pintura do corpo e os retalhos do rosto; o parâmetro `foco` entra
   pelo mesmo caminho do `cansaco`. `GuildPuppetCanvas` ganhou a prop opcional `prepare` (o saguão não a usa).
   Trocar o equipamento remonta o boneco com outra `key`.
4. **Palco é só layout.** A cena da Fase 10 é dois ou mais canvases lado a lado (herói e inimigos), cada um com o
   seu rig e a sua store, mais CSS. Não há motor de cena. Quem decide é o servidor (FSM + WebSocket) e a interface
   só traduz, pela `COMBAT_STATE_MAP`, o estado de combate em estado do ator e gesto. As linhas que dependem de arte
   que ainda não existe (dano, ataque, vitória) estão marcadas `pendingArt` e caem num estado existente.

## O que a Fase 10 precisa trazer

- Rig de combate de lado do herói (andar, atacar, dano, vitória), com a mesma ferramenta de `scripts/hero-avatar/`.
- Rigs dos monstros (goblin, slime), cada um com a própria store e tabela de estados, não um `if` no herói.
- A geração dessa arte gasta crédito do Gemini: precisa de aprovação, como nas outras rodadas.
- A ligação do WebSocket à store (`COMBAT_STATE_MAP` → `react()` e parâmetros).

## Consequências

- Itens acompanham a respiração e a postura do aprendiz. O manto da guilda foi recortado do corpo no tier 1; com o
  corpo pesado (`massa`) o recorte não deforma junto, uma diferença pequena aceita.
- Tiers acima do aprendiz continuam com a pintura estática, até terem rig próprio.
- Só o herói aberto na ficha anima. O medalhão do saguão continua estático.
