# 🛡️ Checklist de Refatoração Frontend — SecondBrain (Nuxt 3)

> **Tech Stack:** Nuxt 3 (Vue 3 + Composition API), TypeScript, CSS Scoped / Tailwind, Sprite Sheets, Web Audio API / Howler.js, Pinia, ECharts.  
> **Padrão de UI:** Viewport 16:9 (Desktop) / 9:16 (Mobile < 960px) — Arquitetura Diegética em 3 Camadas (_Depth Stacking_).  
> **Assets de Referência Visual:** 8 mockups em `art-source/mockups/` (`*-web.png`, `*-mobile.png`; fora de `public/`, ver `art-source/README.md`).  
> **Documento Consolidado:** Incorpora o escopo de `FRONTEND_GUILD_REFACTORING_PLAN.md`.  
> **Última Atualização:** 02/12/2026
> **Status:** Abordagem A Concluída | Engenharia de Software & Componentes Diegéticos Prontos | Todos os 108 itens concluídos (o atlas de sprites foi descartado)

---

## 📊 Resumo de Progresso do Frontend

| Fase / Seção                                                               | Requisitos |  Concluído  |   Status    |
| -------------------------------------------------------------------------- | :--------: | :---------: | :---------: |
| 🏛️ 1. Infraestrutura & Atomic Design Diegético (`components/ui/diegetic/`) |     12     |    12/12    |   🟢 100%   |
| 🎨 2. Tokens CSS, HSL & Responsividade Dinâmica (<960px)                   |     8      |     8/8     |   🟢 100%   |
| 🏰 3. Saguão Central da Guilda (`/`)                                       |     40     |    40/40    |   🟢 100%   |
| ⚔️ 4. Mural de Contratos / Kanban (`/tasks`)                               |     10     |    10/10    |   🟢 100%   |
| 📜 5. Sala de Arquivos & Grimórios (`/projects`)                           |     9      |     9/9     |   🟢 100%   |
| 🗺️ 6. Sala do Astrolábio & Cartografia (`/calendar`)                       |     9      |     9/9     |   🟢 100%   |
| 📋 7. Modais & Overlays Globais Diegéticos                                 |     8      |     8/8     |   🟢 100%   |
| ⚙️ 8. Pinia Stores & Data Mapping RPG                                      |     5      |     5/5     |   🟢 100%   |
| ⚡ 9. Otimização & Asset Pipeline                                          |     7      |     7/7     |   🟢 100%   |
| **TOTAL**                                                                  |  **108**   | **108/108** | **🟢 100%** |

---

## 🏛️ 1. Infraestrutura & Atomic Design Diegético (`components/ui/diegetic/`) 🟢 CONCLUÍDO (12/12)

- [x] Configurar container de palco com aspect-ratio 16:9 travado e centralizado na tela (`pages/index.vue` `.safe-zone`).
- [x] Implementar sistema de ancoragem de UI (`HUD Layer`) com `pointer-events: none` (`.guild-hud-layer`).
- [x] Criar composable de áudio `useGuildAudio()` (gerenciamento de SFX, volume, mutar e variação de tom/pitch com Web Audio API).
- [x] Construir `UiParchmentCard.vue` utilizando HSL CSS puro e gradientes orgânicos em substituição a SVGs estáticos.
- [x] Criar a pasta `components/ui/diegetic/` para isolamento dos componentes físicos do jogo e arquivo de exportação unificado `index.ts`. _(02/12/2026: o barril foi removido, nada o importava; cada componente é importado pelo caminho.)_
- [x] Construir `UiWaxSeal.vue` com suporte a variações de cores: Vermelho Sangue (`#8B0000` / Alta), Azul Místico (`#0077BE` / Média), Verde Musgo (`#2E8B57` / Concluída) e Âmbar (`#D4AF37` / Hábito).
- [x] Construir `UiIronDagger.vue` e `UiIronNail.vue` utilizando `drop-shadow` CSS para fixar tarefas urgentes e atrasadas. _(02/12/2026: removidos, sem uso desde que a adaga saiu do mural.)_
- [x] Construir `UiWoodenFrame.vue` com grid flexível e textura rústica para containers do Kanban e tabelas. _(02/12/2026: removido, as telas usam cenas pintadas.)_
- [x] Construir `UiRunicTile.vue` para placas de cabeçalho das 3 colunas Kanban e dos 7 dias da semana no Calendário. _(02/12/2026: removido, os cabeçalhos viraram placas pintadas e texto na cena.)_
- [x] Construir `UiHourglass.vue` para visualização animada de Pomodoro e tarefas ativas em tempo real. _(04/12/2026: componente removido; a ampulheta dos cartões saiu a pedido e o pomodoro usa o anel da tela de foco.)_
- [x] Construir `UiRibbonMedal.vue` para medalha de fita e cera em tarefas concluídas.
- [x] Construir `UiGrimoireBook.vue` com suporte a cor de capa, lombada e insígnia baseadas nos metadados do projeto.

---

## 🎨 2. Tokens CSS, HSL & Responsividade Dinâmica (<960px) 🟢 CONCLUÍDO (8/8)

- [x] Centralizar detecção de breakpoint no composable `useResponsive.ts` usando `@vueuse/core` (`useBreakpoints`).
- [x] Definir o breakpoint `960px` como divisor oficial entre visões Web (`*-web.webp`) e Mobile (`*-mobile.webp`).
- [x] Criar `assets/css/tokens.css` com paleta HSL da guilda (madeiras carvalho, pergaminhos, selos, pedra e fontes).
- [x] Carregar as fontes do Google Fonts (`Cinzel`, `MedievalSharp`, `Inter`) no `nuxt.config.ts`.
- [x] Criar `assets/css/diegetic-containers.css` com estilos reutilizáveis para pergaminhos, molduras e livros sem SVGs engessados.
- [x] Criar o componente `FieldJournalMobile.vue` para encapsular o Kanban em diário vertical com abas de topo no mobile.
- [x] Criar o componente `GrimoireGridMobile.vue` para organizar a estante de projetos em grade vertical scrollável 3x5.
- [x] Criar o componente `CalendarDrawerMobile.vue` para exibir tarefas do dia em bottom-sheet de pergaminho deslizável com suporte a gestos touch (`@vueuse/gesture`).

---

## 🏰 3. Tela: Saguão Central da Guilda (`/`) 🟢 CONCLUÍDO (40/40)

### 3.1. Cenário Base & Camadas Estáticas

- [x] Carregar imagem base limpa otimizada (`entrada-bg-clean.webp`).
- [x] Posicionar a imagem do overlay da cadeira (`/vfx/chair.webp`) em `z-index: 5` sobre o vão da biblioteca.

### 3.2. Camada de VFX & Iluminação Viva (`z-index: 2`)

- [x] **Tochas das Pilastras e Paredes:** Implementar Spritesheet das labaredas em loop (`GuildVfxLayer.vue`).
- [x] **Dessincronização de Brilhos:** Aplicar `radial-gradient` + `mix-blend-mode: color-dodge` com `animation-delay` em cada tocha.
- [x] **Lareira ao Fundo:** Animação de pulso do fogo + emissão de fagulhas em loop (`GuildParticlesCanvas.vue` + `@keyframes sparkRise`).
- [x] **Banners nas Colunas:** Aplicar balanço suave de vento (`@keyframes bannerSway`) com `transform-origin: top center`.
- [x] **Velas & Candelabros Secundários:** Spritesheet de chama variante para velinhas das mesas/balcão.
- [x] **Partículas Interativas de Poeira Dourada:** Poeira/fagulhas reagindo com repulsão sutil ao movimento do cursor.

### 3.3. Portais & Interatividade de Navegação

- [x] **Arco da Esquerda (Mural de Missões -> `/tasks`):**
  - [x] Mapear o vão com SVG Path / Hitbox dedicada (`GuildArchPortal.vue`).
  - [x] Aplicar iluminação interna suave no `:hover` (`mix-blend-mode: color-dodge`).
  - [x] Exibir tag flutuante (`⚔️ Mural de Missões`) com animação de subida suave.
  - [x] Disparar animação de Camera Zoom (`scale(2.8)`, origin: `11% 50%`) + SFX de passos na pedra ao clicar.
  - [x] Spritesheet de névoa rúnica/portal mágico ativando no hover do Arco de Missões.

- [x] **Porta da Direita (Biblioteca & Arquivos -> `/projects`):**
  - [x] Implementar Sprite Sheet de 9 frames da porta abrindo (`GuildLibraryPortal.vue`).
  - [x] Configurar transição de sprite no `:hover` com `SPRITE_FRAMES` (passando por trás do `chair.webp`).
  - [x] Integrar áudio de ranger de porta no hover e fecho ao sair (`playDoorOpenSound` / `playDoorCloseSound`).
  - [x] Disparar animação de Camera Zoom (`scale(2.8)`, origin: `88% 50%`) + transição de rota ao clicar.
  - [x] Efeito de vazamento de luz dourada entre as frestas da porta da biblioteca ao entreabrir.

- [x] **Escadaria Central (Cartografia / Calendário -> `/calendar`):**
  - [x] Mapear hitbox no topo do mezanino (`GuildDiegeticHotspots.vue`).
  - [x] Efeito de iluminação no hover e tooltip flutuante (`📜 Calendário & Eventos`).
  - [x] Camera Zoom centralizado e navegação.
  - [x] Animação de flâmula pendurada balançando ao focar a escadaria.

### 3.4. Micro-Interações & Sprites de NPCs (Easter Eggs & Props)

- [x] **NPCs (Anão & Elfa):**
  - [x] Posicionar sprites `.png` dos NPCs na cena (`GuildNpcLayer.vue`, âncoras em `assets/data/npc-sprites.json`).
  - [x] Aplicar animação CSS de respiração idle (`@keyframes npcIdle` / `npcBreathe`).
  - [x] Clique nos NPCs ativa balão de fala com frases dinâmicas de progresso do usuário.

- [x] **Vida na Cena — vinhetas pintadas na própria ilustração (pipeline `Frontend/scripts/hall-life/`, ver README):**
  - [x] Corrigir coordenadas: `GuildSceneSpace.vue` + `useSceneSpace.ts` reproduzem o cover/scale do `.master-bg` (grade de calibração em `/?sceneDebug=1`).
  - [x] Pipeline: placa da composição acumulada → edição in-scene no Gemini → extração por diferença (ECC + ΔE + máscara-união) → portão de qualidade → Photoshop opcional (`Hall-Life.psd`, ida e volta sem perda) → WebP.
  - [x] Runtime: `GuildNpcLayer.vue` + `useHallLife.ts` (crossfade 220 ms, tempos sorteados por frame, brilho no ritmo das tochas/lareira, pausa em aba oculta, `prefers-reduced-motion`).
  - [x] Elenco desktop (10 vinhetas, todas aprovadas no portão de qualidade): Gloin no caixote, bardo na escada, recepcionista, orc & halfling no mural, mezanino, planejadores na mesa, brinde na lareira, gato no braseiro, arquivista na biblioteca, viajante chegando.
  - [x] Versão mobile: câmera arrastável sobre a mesma cena expandida (`useHallPan.ts` + `mobileStageLayout` em `useSceneSpace.ts`); o palco 16:9 do desktop é reaproveitado inteiro (vinhetas, marionetes, VFX, portais e folha de missões), com lustres do teto animados e fundo em WebP (`Entrada-expandida.webp`, 1,8 MB). `Entrada-mobile.png` aposentado.
  - [x] Gestos por vinheta (repouso → gesto sorteado → repouso; bardo em loop).
  - [x] Caminhante: viajante entra pela esquerda, para no balcão e volta (`walker.py`, ciclo de 4 passos).
  - [x] Marionetes em loop (`GuildPuppetCanvas.vue` WebGL2, gerado por `loop_rig.py`): Gloin, bardo, recepcionista, mural (orc & halfling), planejadores, mezanino e mesa da lareira — ossos com balanço/aceno, gestos sorteados, patches de rosto/braço gerados por IA em sequência com dissolve.
  - [x] Mesa da lareira: cavaleiro reiluminado com a luz da cena; todos bebem (elfa, anão, gnomo, cavaleiro), mandíbulas falando em rajadas, anão rindo, cavaleiro contando história.
  - [x] Camada da frente para marionetes (`foreground` no manifesto): a mesa da lareira anima na frente das labaredas; o gato vai junto para a mesma camada.
  - [x] Brilho da lareira em camada própria (`GuildVfxLayer part="hearth-glow"`) acima das vinhetas da frente, para a área da mesa pulsar junto com o chão em volta.
- [x] **Missões do Dia na folha do balcão:** pergaminho com selo, tinteiro e pena pintado na cena (vinheta `counter-ledger`); `GuildCounterLedger.vue` escreve as 3 missões a tinta projetadas nos cantos da folha (`useQuadTransform.ts`, homografia `matrix3d`), marcáveis com SFX de folhear; clique abre o Grimório. Mobile/retrato mantém o cartão `GuildDeskBookWidget.vue` (`useDailyMissions.ts` compartilhado).
- [x] **Camada de hotspots com `pointer-events: none`:** só as áreas clicáveis capturam o mouse (antes engolia o hover das vinhetas).
- [x] **SFX de folhear audível:** `playPaperFlipSound` refeito (0,42 s, chiado + assentar) e agendado só após o `AudioContext` retomar.
- ~~**Pilha de Moedas no Balcão**~~ e ~~**Adaga Fincada no Balcão**~~: removidas (destoavam da cena).
- [x] **Caneca de Hidromel:** Clique ativa animação de espuma subindo + SFX de brinde/gole.

---

## ⚔️ 4. Mural de Contratos / Kanban (`/tasks`) 🟢 CONCLUÍDO (10/10)

- [x] Refatorar `pages/Task/index.vue` e criar rota de compatibilidade `pages/tasks/index.vue`. _(02/12/2026: as duas páginas eram cópias idênticas; ficou só `pages/tasks/index.vue`, com `/task` como apelido (`alias`) para links e favoritos antigos, `?taskId=` incluído.)_ _(18/11/2026: as duas rotas viraram wrappers com `layout: false`; a tela mora em `features/tasks/components/page/TasksMural.vue`.)_
- [x] Moldura de madeira maciça sobre parede de pedra rústica, dividida em 3 colunas rúnicas. _(18/11/2026: substituído pela cena pintada `public/imagens/Mural-expandido.webp` — quadro limpo + expansão generativa do Firefly, gradação de cor para a paleta quente do saguão e painéis alargados 1.45x; o quadro ocupa ~90% da largura e as 3 colunas ficam encaixadas nos painéis pintados via `features/tasks/composables/useTasksScene.ts`, com folhas em escala ≥ 1. No mobile/compacto vira diário com abas.)_
- [x] **Coluna "Contratos Abertos" (To Do):** tarefas `todo` com o pergaminho do `Paper.vue` (não o `UiParchmentCard.vue`: trocar o componente quebraria o zoom com abas). _(22/11/2026: o selo de cera de cada coluna foi removido a pedido do usuário; a estampa do projeto continua no cartão.)_
- [x] **Coluna "Em Andamento" (In Progress):** ampulheta `UiHourglass.vue` quando há pomodoros planejados (progresso = feitos/planejados; não existe estado de "Pomodoro rodando" no front, então "ativa" = ainda faltam pomodoros). _(22/11/2026: selo azul removido, como os demais selos de cera. 04/12/2026: a ampulheta dos cartões também foi removida a pedido.)_
- [x] **Coluna "Missões Cumpridas" (Done):** medalha `UiRibbonMedal.vue` e carimbo "CUMPRIDO". _(22/11/2026: selo verde removido.)_
- [x] **Accents de Adagas & Pregos:** tarefas atrasadas (`late === true` ou prazo vencido, e não concluídas) eram presas por `UiIronDagger.vue`. _(22/11/2026: adaga removida a pedido do usuário; o atraso segue visível pelo texto "LATE!" na folha.)_
- [x] **Drag and Drop 3D Tilt:** Manter VueDraggable/HTML5 com inclinação sutil 3D (`transform: rotate(-3deg) scale(1.05)`) e SFX de textura de pergaminho/rascunho ao arrastar. _(18/11/2026: o SFX não existia de fato; agora toca `playParchmentDragSound` no início do arrasto, e o painel de destino ganha realce.)_
- [x] **Abas Superiores Mobile:** abas de madeira no `FieldJournalMobile.vue` ("📜 Contratos", "⚔️ Em Combate", "🏆 Vitórias") ligadas a `uiGuild.mobileTaskTab`; aceitam soltar folhas (mover com mouse no modo compacto).
- [x] SFX Dedicados: pena de ganso (ao salvar), martelo de cera (ao concluir) e folha rasgando (ao excluir), sintetizados em `useGuildAudio` (respeitam o mudo).
- [x] Botão de "Retornar ao Saguão" integrado à UI ancorada com transição de volta ao saguão (`.diegetic-btn-back`).
- **Zoom da folha (23/11/2026):** ao abrir, véu escuro com vinheta atrás da folha e palco amplia e se desloca até o cartão clicado (`TasksMural.vue`, `onZoomStart`). Limitado para não mostrar a borda do palco.
- **Chamas animadas (23/11/2026):** tochas e velas pintadas na arte recebem o mesmo sprite de fogo do saguão (`page/MuralFlames.vue`, posições em `MURAL_FLAMES`).
- **Folha ampliada proporcional à tela (23/11/2026):** altura até 92% da tela e no máximo 980 px (`zoomedPaperSize` em `useZoomAnimation.ts`); a animação de abertura usa a mesma conta.
- **Abas de edição (23/11/2026):** conteúdo das folhas em 1.2x no desktop e ocupando a altura da folha; formulário de edição com descrição que cresce e campos alinhados ao papel.
- **Botão "Novo Contrato" (23/11/2026):** tábua de madeira com cores amostradas do quadro e aro de latão, substituindo o SVG de metal (`layout/Main.vue`).
- **Preview dos cartões (23/11/2026):** textos maiores na cena e uma linha de descrição; "Checklist" sem quebra de linha.
- **Imagem do arrasto (23/11/2026):** o clone do cartão usado como imagem do arrasto sai só no `dragend`, não logo após o `dragstart` (hipótese para o problema de drop no Edge, ainda não confirmada).

---

## 📜 5. Sala de Arquivos & Grimórios (`/projects`) 🟢 CONCLUÍDO (9/9)

- [x] Refatorar `pages/projects/index.vue` eliminando os componentes SVG pesados legados `BookShelf.vue` (24KB) e `WoodenTable.vue` (46KB).
- [x] Criar container fluido `GrimoireShelf.vue` baseado em CSS Grid responsivo com textura de carvalho e entalhes rúnicos dourados (`projects-web.webp`).
- [x] Renderizar cada projeto de `projectStore.projects` como um livro de couro `UiGrimoireBook.vue` onde a cor da capa reflete `project.color`.
- [x] Animação de Livro Abrindo ao selecionar projeto: o tomo sai da capa clicada na estante, vira de frente, a capa de couro (cor do projeto, emblema e título dourados) abre pela lombada, três folhas viram em sequência com som de página e um brilho dourado passa antes de o livro real aparecer. _(29/11/2026: feita em CSS 3D + Web Animations no `GrimoireBookViewer.vue`, sem depender de spritesheet; com "reduzir movimento" o tomo não voa da estante, só abre e folheia no lugar.)_
- [x] **VFX de Aura Rúnica & Poeira:** Brilho rúnico pulsante no hover da lombada e poeira flutuante nos feixes de luz das estantes.
- [x] Refatorar modal `BookModal.vue` estilizado como **Tomo Medieval Aberto em Página Dupla**:
  - Etapas de planejamento: Visão geral, Objetivo SMART, EAP (WBS) & Ondas e Equilíbrio da Jornada.
  - Etapas de execução: Ritmo & Prazo, Mapa de Dependências, Cronograma de Ondas, Riscos e Metas por Ano. _(29/11/2026: "Caminho Crítico" virou "Ritmo & Prazo", "Diagrama PERT" virou "Mapa de Dependências", "Rastreabilidade (RTM)" virou "Equilíbrio da Jornada", "Cronograma (Gantt)" virou "Cronograma de Ondas" e "X-Matrix" virou "Metas por Ano".)_
- [x] Implementar visualização vertical de estante 3x5 scrollável para mobile (`GrimoireGridMobile.vue`).
- [x] Validar a abertura direta de projetos via query params na URL (`/projects?projectId=...`).
- [x] Livro em tela cheia ao selecionar um projeto (`GrimoireBookViewer.vue`): cada página é uma etapa do planejamento (reaproveita as páginas do `BookModal`), fitas por etapa, setas e ←/→, Esc devolve o foco, estado vazio sem planejamento, e "Editar projeto" abre o `BookModal` na mesma etapa. _(28/11/2026: refinada a timeline Rolling Wave conforme o requisito 20 de [REQUISITOS.md](./REQUISITOS.md): linha de foco com três posições, ondas concluídas ou fora do foco compactadas em até cinco por linha, cores para distinguir ondas com/sem tarefas e conectores SVG ondulados; botões de replanejamento lado a lado. Removido o subtítulo descritivo da seção WBS.)_
- **Estante natural (28/11/2026):** os livros ficam de lado na prateleira, em 3D (`.tome-body` com `rotateY`/`rotateX` e origem na base), com lombada e título dourado vertical, bloco de páginas, sombra de contato e couro com tom limitado (`leatherTone`). As baias são recortadas pelo arco (`bayArchClipPath`), então nenhum livro invade o entalhe de cima (`UiGrimoireBook.vue`, `GrimoireBayShelf.vue`, `useLibraryScene.ts`).
- **Luzes da biblioteca (28/11/2026):** chamas das tochas centralizadas e maiores (`LIBRARY_FLAMES`); feixes da janela com nuvens passando e poeira; lanterna do teto com brilho alaranjado suave e leve balanço, sem o efeito de estroboscópio (`LibraryLights.vue`).
- **Ondas (28/11/2026):** conectores em forma de onda quebrando e, com muitas ondas, agrupamento em bandas por trimestre/ano para ocupar menos altura (`ProjectWavesTimeline.vue`, `useWaveTimelineLayout.ts`). O diálogo da onda ganhou o tema de guilda e o botão "Detalhar onda" aparece travado com o motivo ("Libera quando a Onda N estiver ativa"), em vez de sumir (`useWaveHorizon.ts`).
- **Forja de Missões (28/11/2026):** o detalhamento de uma onda em micro-tarefas usa selo de cera, trilho de bronze por pacote, livro-razão dos pacotes, painel de forja e botões de guilda (`.guild-btn` em `diegetic-containers.css`; `InteractiveConversionDialog.vue` e `dialogs/conversion/*`). O mapa da WBS virou pergaminho.
- **Rastreabilidade (28/11/2026):** a RTM ocupa as duas folhas, com fonte maior e botões expandidos. A matriz mostra item, nível, pacotes da WBS e andamento por onda, com resumo do escopo, vínculo de pacotes por item e geração da jornada que substitui em vez de duplicar (`RTMMatrix.vue`, `RTMPage.vue`, `useJourneyScope.ts`).
- **Ritmo & Prazo (28/11/2026):** substitui o Caminho Crítico: "🧭 Próximos passos" (liberadas × esperando) e "⏳ Prazo & folga" (término previsto no ritmo planejado e real, folga ou atraso, horas/semana necessárias, atraso da onda atual) (`CriticalPathPage.vue`, `usePace.ts`). Removidos `CriticalPathAnalysisPanel.vue` e `ProjectBufferDashboard.vue`.
- **Mapa de Dependências (29/11/2026):** substitui o Diagrama PERT/CPM. Tarefas da onda em colunas da esquerda para a direita, sem motor de layout; resumo com liberadas, gargalo principal e sequência mais longa; clique destaca o caminho da tarefa e abre um painel com o que ela espera e o que libera (`DependencyMapPage.vue`, `useDependencyMap.ts`). Removidos a visualização com Cytoscape, os 22 composables de `composables/features/pert/` e as dependências `cytoscape*`.
- **Riscos (29/11/2026):** registro em cartões ocupando a folha dupla, com severidade, probabilidade e impacto em palavras, sinal de alerta, ação, situação e "Virar tarefa" (a ação vira micro-tarefa da onda atual). A avaliação usa o contexto real do projeto, montado no backend; antes recebia um texto fixo (`RiskPage.vue`, `RiskLedger.vue`, `useRisks.ts`). Removidos `RiskRegisterList.vue`, `RiskRegister.vue` e `EVMDashboard.vue`.
- **Curva S (29/11/2026):** planejado × realizado na mesma base da previsão do ritmo, num bloco recolhível de Ritmo & Prazo, com gráfico SVG e frase simples (`CriticalPathPage.vue`, `usePace.ts`).
- **Cronograma de Ondas (29/11/2026):** substitui o Gantt, que ficava vazio porque procurava o id do projeto na rota. Mostra o eixo do projeto inteiro (ondas como barras, viradas de ano, marcos em faixas sem sobreposição), a janela "perto de agora" (atual + 3) e a onda atual em fatias (`WaveSchedulePage.vue`, `useWaveSchedule.ts`). Removidos `GanttPage.vue`, `GanttChartVisualization.vue` e `useGanttData.ts`.
- **Equilíbrio da Jornada (29/11/2026):** a RTM virou um painel de alertas (hábito tarde, buraco longo, pacote órfão, item sem pacote) com uma faixa por item ao longo das ondas e as horas feitas/planejadas. A tabela de vínculos fica recolhida em "Editar vínculos" (`RTMPage.vue`, `JourneyBalancePanel.vue`, `useJourneyBalance.ts`).
- **Metas por Ano (29/11/2026):** substitui a X-Matrix. Há um cartão por ano, com a meta editável no lugar, horas feitas × planejadas, frentes e marcos, além de um aviso dos anos sem meta (`YearlyGoalsPage.vue`, `useYearlyPlan.ts`). Removidos `XMatrix.vue`, `XMatrixPage.vue` e `useVisualizationApi.ts`.
- **Backlog & Progresso removido (29/11/2026):** página legada. O mapa de atividade usava o prazo no lugar da data de conclusão, o backlog não era editável no livro e os números repetiam Ritmo & Prazo e o Cronograma. Removidos `BacklogAndProgress.vue`, `BacklogSection.vue`, `ProgressSection.vue` e `ActivityGraph.vue`; o campo `backlogIdeas` continua no projeto, sem tela. Ainda não há registro manual de sessões de estudo.

---

## 🗺️ 6. Sala do Astrolábio & Cartografia (`/calendar`) 🟢 CONCLUÍDO (9/9)

- [x] Criar a nova página Nuxt `pages/calendar/index.vue` e registrar na navegação panorâmica da guilda.
- [x] **Sala de Campanhas (01/12/2026):** nova arte `Calendar-expandido.webp` (a mesma guilda das outras salas) com o calendário no quadro (`CalendarRoom.vue`, `CalendarBoard.vue`, `CalendarWeek.vue`), agenda no rolo (`CalendarAgenda.vue`), cartão rápido da missão, reagendar arrastando e versão de celular. Marcas: tarefas, hábitos, prazos de projetos e ondas (`GET /calendar/waves`). O `AstrolabeBoard.vue` citado antes nunca existiu.
- [x] Implementar cabeçalhos rúnicos para os 7 dias da semana usando `UiRunicTile.vue`.
- [x] Renderizar os 35 quadros de pergaminho do mês atual conectando os prazos do `taskStore`.
- [x] **Astrolábio 3D (02/12/2026):** substitui o spritesheet. A esfera armilar é um modelo 3D em WebGL puro, sem biblioteca (`CalendarSphere.vue`, `useArmillary.ts`): anéis, globo e haste em código, sombreamento em 5 faixas com as cores amostradas da pintura, contorno escuro e ruído para imitar o pincel. Gira devagar enquanto o mouse está em cima e dá três voltas com inércia ao clicar, pousando na mesma pose; os estalos do som seguem a rotação real. Sem WebGL, volta ao brilho correndo pelo latão. A base e o pedestal continuam pintados (`sphere-plate.webp`).
- [x] Flâmulas com física de balanço.
- [x] **Linhas de Rota Rúnicas (02/12/2026):** no quadro do mês, cada projeto ganha um traçado brilhante que liga em ordem de data o começo e o fim das ondas e o prazo final, na cor do projeto (`CalendarRoutes.vue`, contas em `calendarRoutes.ts`). Arcos tracejados em movimento, marcos em losango rúnico e uma centelha que percorre a rota; até 6 projetos, cada um numa faixa própria do quadrado. O PERT foi removido do livro, então os marcos vêm das ondas e do prazo. Só no mês (na semana não aparece); não recebe mouse e é `aria-hidden`.
- [x] Criar o painel lateral em pergaminho para listar obrigações do dia selecionado.
- [x] Implementar versão adaptativa mobile (`CalendarDrawerMobile.vue`) com bottom-sheet deslizável e gestos touch.
- **Objetos vivos da sala (02/12/2026, `CalendarProps.vue`):** recortes da pintura animados por cima da cena, com os scripts em `Frontend/scripts/calendar-scene/` (`build_props.py` gera os recortes em `public/imagens/calendar/` e as medidas em `features/calendar/data/calendar-sprites.json`). Inclui janela com estrelas, pássaro e nuvem, e estandartes em faixas que balançam mais embaixo do que em cima. Só a ampulheta e o astrolábio recebem o mouse; tudo é `aria-hidden`.
- **Ampulheta de areia (02/12/2026):** vidro limpo pintado e areia simulada em canvas 2D (`CalendarHourglass.vue`, `useHourglassSand.ts`). A ampulheta inteira (moldura, vidro e areia) vira 180° em 1,1 s, com um pulo curto; a areia velha gira junto e a nova se assenta por baixo. O fio de grãos cai a 36 s por ciclo, em ritmo constante, e o primeiro clique casa com a areia pintada.
- **Testes e pipeline:** `use-armillary`, `use-hourglass-sand`, `calendar-hourglass` e `calendar-props` cobrem a geometria, a simulação, o plano B sem WebGL e a ordem dos cliques. O jsdom não tem WebGL nem canvas, então os testes usam `getContext` simulado. A fluidez na GTX 1050 do usuário ainda não foi medida, só em navegador de software.

---

## 📋 7. Modais & Overlays Globais Diegéticos 🟢 CONCLUÍDO (8/8)

- [x] Modal de Tarefas Diárias base (Livro do Balcão) funcional (`GuildReceptionDesk.vue`).
- [x] HUD Superior base (Nível, XP, Streak, Mute) em `GuildTopBanner.vue`.
- [x] Widget do livro do balcão para visualização rápida (`GuildDeskBookWidget.vue`).
- [x] **Polimento dos Overlays Globais:** Transição de `.light-transition-overlay` com vinheta/vignette diegética e partículas de poeira.
- [x] **Sistema de Notificações Diegéticas (02/12/2026):** os avisos globais (`NoticeHost.vue`, fila em `useNotice.ts`) viraram pergaminhos com rolo no topo e borda de baixo rasgada. Caem do alto, balançam e assentam, e o selo de cera (vermelho `!`, verde `✓`, azul `✦`) é carimbado em seguida. Ao sair, deslizam e os outros sobem (`TransitionGroup`). Mesma API de antes: `notify(texto, tipo)`.
- [x] **Responsividade Fina dos Modais:** Adaptação pixel-perfect do Grimório e HUD para telas mobile ultra-narrow.
- [x] **Barra Flutuante Mobile:** Refinar `GuildMobileJournal.vue` para alternar telas via bottom journal rústico.
- [x] **Controle de Mute/Unmute:** Persistir preferência de áudio no `localStorage` com indicação rúnica no banner.
- **Navegação global entre salas (02/12/2026):** de qualquer sala (mural, biblioteca, calendário) dá para ir direto a outra, sem passar pelo saguão (`components/layout/GuildRoomNav.vue`, salas e atalhos em `composables/ui/useRoomNav.ts`, montada em `app.vue`). No desktop é uma tábua de madeira no canto superior esquerdo com as quatro salas (a atual em dourado; o nome aparece ao passar o mouse ou focar) e atalhos `Alt+1..4`. Em telas estreitas vira um botão redondo no canto de baixo que abre a lista para cima, sem cobrir as barras de baixo. Toca os passos na pedra ao trocar. Substitui os três botões "Retornar ao Saguão" (`CalendarRoom`, `TasksMural`, `pages/projects`); os ícones de voltar dos diários de celular continuam. Fica escondida no saguão, que tem os portais.

---

## ⚙️ 8. Pinia Stores & Data Mapping RPG 🟢 CONCLUÍDO (5/5)

- [x] `stores/uiGuild.ts` para gerenciar estado diegético (`activeRoom`, `mobileTaskTab`, `selectedCalendarDate`, `isGrimoireOpen`, `cameraPosition`).
- [x] `stores/task.ts` com getters de tarefas por status e data.
- [x] `stores/project.ts` com metadados visuais (`leatherColor`, `emblemIcon`, `runicCategory`).
- [x] Mapear livro de registro em `GuildReceptionDesk.vue` com métricas acumuladas (XP, missões ativas, taxa de hábitos do dia).
- [x] Suporte a navegação por Deep Links diegéticos (`/projects?projectId=...` e `/tasks?taskId=...` / `/Task?taskId=...`).

---

## 🛠️ 9. Matriz de Mapeamento de Arquivos e Modificações

| Ação       | Caminho do Arquivo                                              | Descrição da Alteração                                                       |
| :--------- | :-------------------------------------------------------------- | :--------------------------------------------------------------------------- |
| `[NEW]`    | `art-source/mockups/*.png`                                      | 8 mockups de referência da guilda (`Entrada-web`, `tasks-mobile`, etc.)      |
| `[NEW]`    | `assets/css/tokens.css`                                         | Variáveis HSL diegéticas (cores de madeiras, pergaminhos, selos, fontes)     |
| `[NEW]`    | `assets/css/diegetic-containers.css`                            | Estilos reutilizáveis para pergaminhos, molduras e livros sem SVGs estáticos |
| `[NEW]`    | `stores/uiGuild.ts`                                             | Store Pinia para controlar sala ativa, abas mobile e estado de animações     |
| `[NEW]`    | `composables/ui/useResponsive.ts`                               | Composable para controle centralizado de breakpoints (960px)                 |
| `[NEW]`    | `components/ui/diegetic/UiParchmentCard.vue`                    | Componente de pergaminho flexível com cantos orgânicos HSL                   |
| `[NEW]`    | `components/ui/diegetic/UiWaxSeal.vue`                          | Componente de selo de cera 3D por prioridade e status                        |
| `[NEW]`    | `components/ui/diegetic/UiIronDagger.vue`                       | Componente de adaga fixadora de tarefas atrasadas                            |
| `[NEW]`    | `components/ui/diegetic/UiIronNail.vue`                         | Pregos e percevejos rústicos decorativos                                     |
| `[NEW]`    | `components/ui/diegetic/UiWoodenFrame.vue`                      | Moldura container maciça flexível para o Kanban                              |
| `[NEW]`    | `components/ui/diegetic/UiRunicTile.vue`                        | Placa rúnica para títulos de colunas e dias da semana                        |
| `[NEW]`    | `components/ui/diegetic/UiHourglass.vue`                        | Ampulheta com areia animada para Pomodoro                                    |
| `[NEW]`    | `components/ui/diegetic/UiRibbonMedal.vue`                      | Medalha de fita para tarefas concluídas                                      |
| `[NEW]`    | `components/ui/diegetic/UiGrimoireBook.vue`                     | Livro de couro personalizável por projeto                                    |
| `[NEW]`    | `features/tasks/components/kanban/FieldJournalMobile.vue`       | Diário de campo mobile com abas rústicas (Contratos, Combate, Vitórias)      |
| `[NEW]`    | `features/projects/components/GrimoireGridMobile.vue`           | Grade vertical 3x5 de grimórios de projetos para dispositivos móveis         |
| `[NEW]`    | `features/calendar/components/CalendarDrawerMobile.vue`         | Bottom-sheet deslizável diegética de tarefas do dia no calendário            |
| `[NEW]`    | `features/projects/components/GrimoireShelf.vue`                | Estante de madeira maciça responsiva para projetos com entalhes rúnicos      |
| `[NEW]`    | `pages/tasks/index.vue`                                         | Rota canônica `/tasks` para navegação universal sem case-sensitivity         |
| `[NEW]`    | `components/layout/GuildEnvironment.vue`                        | Layout panorâmico raiz com iluminação e parallax                             |
| `[NEW]`    | `pages/calendar/index.vue`                                      | Nova rota para a tela de observatório e calendário                           |
| `[MODIFY]` | `nuxt.config.ts`                                                | Importação das fontes do Google (Cinzel, MedievalSharp) e CSS globals        |
| `[MODIFY]` | `layouts/default.vue`                                           | Envelope das páginas no `<GuildEnvironment>` panorâmico                      |
| `[MODIFY]` | `pages/index.vue`                                               | Dashboard do Saguão Central em 3 camadas                                     |
| `[MODIFY]` | `pages/tasks/index.vue`                                         | Header diegético com retorno, container stone wall e deep link ?taskId       |
| `[MODIFY]` | `pages/projects/index.vue`                                      | Substituição dos SVGs estáticos pesados pela estante de carvalho             |
| `[MODIFY]` | `features/projects/components/BookModal.vue`                    | Refatoração para tomo aberto em página dupla com ECharts                     |
| `[MODIFY]` | `features/projects/components/pages/CriticalPathPage.vue`       | Página "Ritmo & Prazo": próximos passos e previsão pelo ritmo                |
| `[MODIFY]` | `features/projects/components/sections/RTMMatrix.vue`           | Matriz por pacotes da WBS e ondas, com resumo do escopo                      |
| `[NEW]`    | `features/projects/components/pages/DependencyMapPage.vue`      | Mapa de Dependências da onda (colunas, gargalos, sequência mais longa)       |
| `[NEW]`    | `features/projects/composables/useDependencyMap.ts`             | Posições do mapa, destaques e textos                                         |
| `[DELETE]` | `features/projects/components/pages/PertDiagramPage.vue`        | Substituída pelo Mapa de Dependências                                        |
| `[DELETE]` | `composables/features/pert/*`                                   | 22 composables do layout Cytoscape do PERT                                   |
| `[NEW]`    | `features/projects/components/sections/RiskLedger.vue`          | Registro de riscos em cartões com "Virar tarefa"                             |
| `[NEW]`    | `features/projects/components/pages/WaveSchedulePage.vue`       | Cronograma de Ondas (eixo, marcos, perto de agora, fatias)                   |
| `[NEW]`    | `features/projects/components/sections/JourneyBalancePanel.vue` | Equilíbrio da Jornada (alertas e faixas por item)                            |
| `[NEW]`    | `features/projects/components/pages/YearlyGoalsPage.vue`        | Metas por Ano (meta editável, horas, frentes, marcos)                        |
| `[DELETE]` | `features/projects/components/sections/EVMDashboard.vue`        | Curva S levada para Ritmo & Prazo                                            |
| `[DELETE]` | `features/projects/components/pages/GanttPage.vue`              | Substituída pelo Cronograma de Ondas                                         |
| `[DELETE]` | `features/projects/components/sections/XMatrix.vue`             | Substituída por Metas por Ano                                                |

---

## ⚡ 10. Otimização & Asset Pipeline 🟢 CONCLUÍDO (7/7)

- [x] Converter todas as imagens estáticas de fundo para o formato `.webp`.
- [x] Comprimir Sprite Sheets em PNG 8-bit sem perda de transparência.
- [x] Aplicar `will-change: transform, filter, background-position` em elementos com animação contínua.
- [x] Realizar pré-carregamento (_preload_) das imagens e sons das telas principais no carregamento do app.
- ~~**Atlas de Spritesheets (Sprite Packer)**~~ _(02/12/2026, descartado)_: a premissa não vale mais. O app tem só 4 arquivos de sprite (chama, vela, porta e cadeira), reaproveitados em várias salas e com cache do navegador, então um atlas não reduziria requisições de forma perceptível e exigiria refazer a conta de quadros de 5 componentes.
- [x] **Poda da arte fonte no build (02/12/2026):** `public/` guardava ~197 MB de PNGs de mockups e cenas grandes que nenhum código carrega (só os `.webp`), e o Nitro os copiava para o servidor. Um hook de `compiled` em `nuxt.config.ts` (`build/prunePublic.ts`) apaga da saída do build os PNGs de `images/guild/`, `imagens-geradas/` e direto de `imagens/`, mais atalhos `.lnk`: `.output/public` foi de 220 MB para 21 MB. Os arquivos continuam no repositório para os scripts de `scripts/`; em desenvolvimento nada é podado.
- [x] **Sprites da porta e da cadeira em WebP (02/12/2026):** `door-spritesheet` de 2,9 MB para 1,5 MB e `chair` de 251 KB para 76 KB, sem perda (lossless, mesmas dimensões). Removidas 3 cópias de sprites de chama/vela em `public/vfx/` que ninguém usava (o app usa as de `assets/img/`).
- [x] **Profiling de Performance GPU/CPU (02/12/2026):** gravação no Chrome DevTools feita pelo usuário (`localhost:8080`), que considerou o desempenho bom. Medidas da gravação: LCP 1,23 s, INP 197 ms (no limite do "bom", 200 ms) e CLS 0,00; o trabalho pesado da thread principal se concentra no carregamento inicial, não durante o uso. Ainda não há medição separada por sala nem em celular real: se algum aparelho fraco engasgar, repetir a gravação (10 s por sala, `CPU 4x slowdown`) olhando o astrolábio 3D, a ampulheta, as chamas e as marionetes.
- **Limpeza de código morto (02/12/2026):** removidos sem uso comprovado por busca de importações e de tags, e pelo build de produção: `GrimoireShelf`, `ChecklistEmbedded`, `MicroTaskDetailSection`, `PERTDisplay`, `PERTEstimationCard`, `ui/svg/BookShelf`, `Book` e `IconButton`; o layout `default.vue` com seu `Sidebar` (todas as páginas usam `layout: false`); o middleware global que só imprimia um log; `temp_delete.vue`, `logo.png` e `tippy-js.d.ts`; o CSS `.diegetic-btn-back` e 8 `console.log` de depuração. Também saíram 5 specs que ficavam fora de `tests/unit` (nunca rodavam) e testavam cópias da lógica dentro do próprio arquivo, sem importar o código do projeto. Segunda rodada: removidos os 8 barris `index.ts` sem importador (`composables/`, `features/`, `ui/`, `utils/`, `features/tasks/components/`, `components/ui/diegetic/`, `stores/`, `models/`; só `composables/api/index.ts` é usado) e, com eles, os arquivos que só eles exportavam (`UiIronDagger`, `UiIronNail`, `UiRunicTile`, `UiWoodenFrame`, `BackgroundDecor`, `StatsCard`, `Card`, `useTasks`, `useWbsApi` e `useDateFormat`), sem nenhum código que dependesse do auto-import dos barris. Dependências sem uso saíram do `package.json` (`dagre`, `tippy.js`, `formdata-polyfill`, `unplugin`, `sass`, `sass-loader`, o que tirou ~70 pacotes do lock, a maioria do webpack); `assets/main.scss` virou `main.css` (era CSS puro) e `@types/node` passou a ser declarada, porque vinha de carona no webpack. Terceira rodada: removido `plugins/lucide.ts`, que registrava os 3.188 ícones do lucide como componentes globais sem que nenhuma tela os usasse (só `BookModal` e `DatePickerField` importam um ícone cada). Medido com dois builds de produção: JS total 2.915 KB para 2.375 KB (comprimido, 926 KB para 791 KB) e chunk de entrada 826 KB para 287 KB. Quarta rodada: o plugin do Vuetify deixou de registrar todos os componentes e diretivas (`components` e `directives` em `plugins/vuetify.ts`); o `vite-plugin-vuetify` importa só o que os templates usam. Medido com dois builds: JS 2.375 KB para 2.180 KB (comprimido, 791 KB para 734 KB) e CSS 1.090 KB para 1.000 KB; conferido em modo de desenvolvimento no mural, no calendário e no livro de projetos, sem aviso de componente não resolvido. Quinta rodada: a fonte `@mdi/font` (CSS de 408 KB e fonte de 394 KB a 1,3 MB em 4 formatos) deu lugar a ícones SVG só dos 69 usados (`@mdi/js`, tabela em `composables/ui/mdiIcons.ts`, conjunto de ícones em `plugins/vuetify.ts`). Os templates continuam escrevendo `mdi-nome`, sem mudança; o teste `mdi-icons.spec.ts` falha se algum nome usado ou montado em tempo de execução faltar na tabela e monta `VIcon` e `VBtn` reais. Medido: CSS 1.000 KB para 685 KB (comprimido, 169 KB para 117 KB), CSS de entrada 572 KB para 257 KB, a fonte deixou de ser baixada (woff2 de 394 KB) e a saída do build foi de 21 MB para 17 MB; o JS cresceu 25 KB (10 KB comprimidos) pelos desenhos e pelo conjunto. Conferido no navegador nos sinos do painel de filtros, nas setas dos seletores e no fechar. Sexta rodada: a rota `/Task` deixou de ser uma página duplicada (virou apelido de `/tasks`, e saíram as regras `ssr: false` e o mapeamento de prefetch do endereço antigo). As fontes da arte saíram de `public/` para `art-source/` (`scenes/` e `mockups/`, com README; a arte sem uso, como as moedas do balcão e a porta fechada, foi apagada): ficaram só `public/imagens/` (servida) e `art-source/`, sumiram `public/images/`, `public/imagens-geradas/` e `public/assets/`, e as 8 cópias triplicadas dos mockups viraram uma; os 3 scripts que liam essas imagens foram reapontados e a poda do build ficou só como rede de segurança. Também saíram os 5 barris restantes de `features/projects/components/` e `cardAccents.ts` deixou de ficar dentro de `components/` (Nuxt avisava de nome duplicado). Sétima rodada (organização): `composables/ui/` foi dividido por finalidade, com o som em `composables/audio/` e a geometria e os dados de cada sala em `composables/scene/`; os três JSONs de sprites foram para `assets/data/` (com `hall-life.json`, em kebab-case) e os scripts Python que os gravam foram reapontados. O `Frontend/README.md`, que era o texto padrão do Nuxt, foi reescrito (como rodar, estrutura, convenções e pipeline de arte), e saíram `tests/sprint6-qa.spec.ts` (importava `@jest/globals`, nunca rodava), `tests/sprint4-qa-checklist.ts` (roteiro manual com tudo "Not Started") e `.tsupgrader/`. Oitava rodada (por sala): o código de cada sala foi reunido em `features/<sala>/` com `components/`, `composables/` e `data/` (`calendar`, `hall`, `tasks`, `projects`), decidido pelo grafo de imports (o que só uma sala usa vai para ela; o que várias usam fica em `composables/` e `components/`); o `taskFilters`, compartilhado, foi para `composables/utils/` e `composables/features/` deixou de existir; o Tailwind passou a ler `features/`. Em arquivos grandes: o CSS de 9 componentes foi para arquivos `.css` ao lado (`<style scoped src>`), e o `useGuildAudio` (831 linhas) foi dividido em `audioEngine`, `hallSounds`, `muralSounds` e `calendarSounds`, com um teste que roda os 17 sons e o dispatcher contra um `AudioContext` de mentira. Passaram de 13 para 0 os arquivos com mais de 700 linhas (o `InteractiveConversionDialog` caiu de 818 para 691: tem teste de componente, `tests/unit/interactive-conversion-dialog.spec.ts`, 49 casos validados por 20 quebras propositais (19 pegas; a 20ª é equivalente), e as contas de missões foram para `conversionTasks.ts`, com `tests/unit/conversion-tasks.spec.ts`; achados que ficaram como estão: a poda por prioridade pode cortar a tarefa mais importante, e as chaves especiais do Duolingo só casam sem acento) (o `WBSPage` caiu de 820 para 547 linhas: tem teste de componente, `tests/unit/wbs-page.spec.ts`, 32 casos validados por 11 quebras propositais, e a lógica foi para `features/projects/composables/wbsEditing.ts`, que também aproveita `countLeaves` e `sumHours` de `planningTree`; arrastar um nó para dentro de um descendente dele, que fazia o nó sumir, agora não faz nada) (o `ProjectPlannerDialog` caiu de 987 para 498 linhas: tem teste de componente, `tests/unit/project-planner-dialog.spec.ts`, 28 casos validados por 7 quebras propositais, e a lógica foi para `useProjectPlanner`, `usePlannerQuestions` e `planningTree`, com os 28 casos passando sem mudança) (o `KanbanBoard` caiu para 622 linhas ao ter o arrastar extraído para `useKanbanDrag` e as regras para `kanbanRules`, com os testes de antes passando sem mudança). O `KanbanBoard` tem teste de componente (`tests/unit/kanban-board.spec.ts`, 29 casos: colunas, filtros, regras de mover, arrastar e soltar, carregamento preguiçoso, zoom e feedback de conclusão), validado por mutação (6 quebras propositais do componente, todas pegas); os outros três também têm teste de componente, escrito antes de extrair a lógica.
