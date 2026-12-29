# ADR-024: Sugestões de progresso e lugares da cidade (contratos das Fases 15A e 17A)

- **Status**: 📝 Proposto
- **Data**: 2026-12-22
- **Domínio**: Backend, Frontend e cliente desktop

## 1. Contexto

A Fase 15A (progresso automático) cria sugestões que as Fases 15B e 18 também vão usar. A 17A (cidade), feita depois do release da Fase
17, cria os lugares que as Fases 18, 19 e 20 vão ocupar. Este documento combina os dois formatos antes do código.

## 2. Decisão

### 2.1 Progresso deduzido é sempre uma sugestão

| Campo                  | Regra                                                                                |
| ---------------------- | ------------------------------------------------------------------------------------ |
| `kind`                 | `session` (tempo trabalhado), `step` (passo da checklist) ou `task` (concluir)       |
| `source`               | `github`, `guardian`, `calendar`, `document` ou `study` (este só na Fase 18)         |
| `evidenceKey`          | Identifica a evidência (ex.: SHA do commit). A mesma chave nunca gera duas sugestões |
| `taskId`, `dayKey`     | A tarefa e o dia local da evidência                                                  |
| `startedAt`, `endedAt` | Obrigatórios em `session`                                                            |
| `step`                 | O texto do passo da checklist, só em `step`                                          |
| `confidence`, `reason` | De 0 a 1, e uma frase curta que a pessoa entende                                     |
| `status`               | `pending`, `accepted`, `edited`, `discarded` ou `expired`                            |

- Nada muda numa tarefa antes do aceite, salvo regra automática que a pessoa ligou.
- Aceitar usa o caminho que já existe (tarefas e Pomodoro). O módulo novo nunca grava direto nas coleções dos outros.
- Uma sessão sugerida não pode se sobrepor a uma já registrada: o tempo conta uma vez. Só entra o pedaço livre do horário.
- A sessão aceita é gravada com o tipo `tracked`. Quem mede tempo gasto a inclui (semana, vício de estimativa, planejado × feito). Quem
  mede foco de verdade não a conta (portão do chefe, trabalho profundo, Sanidade).
- Ela rende metade do XP de foco, pelo evento `pomodoro.session_tracked`, e nada mais. Não publica `pomodoro.session_logged`, que
  encerraria o combate e a Aventura em andamento.
- Sugestão sem resposta em 7 dias expira sem efeito e sem culpa.
- Sessões da mesma tarefa que se sobrepõem viram **uma pergunta só** na leitura (`fusion.util.ts`), e respondem juntas. No banco cada
  fonte guarda a sua, para poder crescer e aprender em separado. Começo estimado não passa por cima do que outra fonte viu de fato.
- **Aprender é conta sobre as respostas**, sem IA: três recusas seguidas calam a fonte naquela tarefa, até a pessoa pedir para voltar;
  recusas baixam a confiança; e o ajuste habitual do começo estimado passa a valer sozinho.
- **Regra automática** vale para uma tarefa e uma fonte, registra tempo e passos 30 minutos depois do fim, e nunca conclui a tarefa.
  Trabalho visto por outra fonte sem regra continua perguntando. Desfazer apaga a sessão, devolve os pomodoros e lança o XP ao contrário.

### 2.2 "Encerrar o dia" recebe blocos, um por fase

A ordem é: confirmar o que foi feito (15A), pendências, preparo de amanhã e, depois, o debriefing (15B). Cada bloco é um componente
próprio, porque `DayClosing.vue` já passa das 400 linhas. Nenhum bloco impede de encerrar.

### 2.3 Lugares: estender a lista de salas que já existe

- `GUILD_ROOMS`, em `useRoomNav.ts`, já alimenta a barra, a rota e os atalhos. A cidade a estende com a área (Guilda ou cidade), o
  estado (aberto ou em construção) e a cena, em vez de criar um segundo catálogo.
- Lugar novo entra **no fim da lista**: o atalho Alt+número usa a posição.
- Rotas atuais não mudam. Todas as 8 salas já criadas (incluindo o Salão de Crônicas em `/chronicles`) permanecem dentro da Guilda; o Portão da cidade abre a rota própria `/city/gate` ("Fora dos Muros"), dedicada ao mapa da Campanha e às regiões da Aventura.
- Prédio em construção não tem rota.
- A ordem inicial preserva as oito salas da Guilda; o mapa é o nono lugar (`/city`) e a Praça Central é o décimo (`/city/plaza`).
  `Alt+1` a `Alt+9` mantêm seus destinos; `Alt+0` alcança o décimo lugar aberto.

### 2.4 Mapa de Athenodora e Praça Central

- `/city` abre em tela cheia (`100vw × 100dvh`) com o mapa isométrico ilustrado interativo de Athenodora — destacando os **7 marcos da Cidade** (`Guilda`, `Praça Central`, `Portão` e os 4 prédios em obra, vinculados dinamicamente a `GUILD_ROOMS`, carregados sob demanda em WebP responsivo `public/imagens/city/athenodora-map*.webp`, com hover em toda a silhueta, anel cartográfico/partículas em CSS/SVG e rolagem panorâmica no celular) — e alterna em 1 toque pelo botão **Lista** para a lista textual acessível completa (salas dentro da Guilda + lugares fora dela); `/city/plaza` abre a cena aproximada da Praça Central; `/city/gate` abre o Portão da Cidade ("Fora dos Muros") com `CampaignMap`, trilha da região atual (`AdventureMap` + `AdventurePlaces`), marcos conquistados e `DestinyMap`.
- As cenas e suas ilustrações só são entregues quando suas rotas são abertas. A luz deriva da hora local e se atualiza durante a visita.
  Habitantes reutilizam `GuildPuppetCanvas` em modo independente; o perfil conservador desativa os bonecos, e ambos os componentes respeitam
  `prefers-reduced-motion`.
- As ilustrações atuais seguem o traço desenhado à mão da Guilda em continuidade visual entre o mapa panorâmico e o recorte da praça (`public/imagens/city/athenodora-map*.webp` e `public/imagens/city/plaza*.webp`), mantendo os PNGs originais apenas em `art-source/mockups/` (excluídos da imagem Docker via `.dockerignore`). O orçamento adicional autorizado em 29/12 foi de até 3 chamadas Gemini (2/3 consumidas); novas gerações dependem de nova autorização.
- A composição segue as camadas diegéticas da [ADR-006](006-diegetic-ui-architecture.md): arte de fundo, luz e habitantes; os
  títulos, ações, mapa e lista permanecem elementos DOM acessíveis.
- A porta do Saguão usa um componente próprio e a transição curta de câmera já existente. O retorno explícito à Guilda mantém a
  navegação direta; no celular, o Saguão também oferece um acesso direto à praça.
- O Portão na cena da praça e no mapa é um link DOM acessível para `/city/gate`. A apresentação da praça aparece na primeira visita, tem três passos
  e pode ser pulada; a conclusão fica no armazenamento local do navegador.
- Marcas de progresso da campanha não são inferidas pela cena. A praça lê `GET /adventure/campaign-progress/:userId`,
  que consulta o estado existente sem criar uma campanha vazia e devolve somente regiões alcançadas e marcos conquistados.
  Regiões futuras não fazem parte da resposta, mesmo como destinos bloqueados.
- O mapa abre em um toque (`CityMapAccess`, oculto no Modo Foco e na própria rota `/city`, posicionado acima da `PhoneBar` no celular para não cobrir controles de topo) e o destino é escolhido em outro. A `PhoneBar` mantém os caminhos diários existentes, sem obrigar a pessoa a passar pela praça.

## 3. Drivers

- Automatizar sem tirar da pessoa a palavra final.
- Não contar o mesmo trabalho duas vezes quando duas fontes o percebem.
- Crescer a cidade um prédio por fase, sem refazer a navegação.

## 4. Consequências

- **Positivas**: a Fase 18 entra como mais uma fonte; as Fases 18, 19 e 20 só acrescentam lugares.
- **Trade-offs**: a lista de salas passa a ter dois usos, e a ordem dela vira parte do contrato.

## 5. ADRs Relacionadas

- [ADR-006](006-diegetic-ui-architecture.md) · [ADR-011](011-domain-events-bus.md) ·
  [ADR-012](012-repositories-and-context-boundaries.md) · [ADR-016](016-invisible-routine-anchors-and-shutdown.md) ·
  [ADR-018](018-phase-11-assisted-monitoring-and-ema.md) · [ADR-020](020-phase-10-pixel-art-direction.md) ·
  [ADR-023](023-hero-vitals-and-shared-contracts.md)
