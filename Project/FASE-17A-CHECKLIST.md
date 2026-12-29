# Fase 17A: checklist da Cidade

**Começa depois da Fase 17 e do release em nuvem.** Branch `feat/phase-17a-city`. Os números entre parênteses são os itens da Fase
17A em [REQUISITOS.md](REQUISITOS.md). O contrato dos lugares está na
[ADR-024](adr/024-progress-suggestions-and-city-places.md).

**Regra da fase:** a cidade não pode deixar nenhum caminho de uso diário mais longo do que é hoje.

## Decidir antes de escrever código

- [x] Nome da cidade: **Athenodora**. Orvalho continua sendo a vila da floresta na campanha.
- [x] Orçamento original de arte (12): estudo vetorial manual, sem novas gerações nem créditos pagos; fachadas de fundo adicionadas em edição: [city-plaza-study.svg](../Frontend/art-source/mockups/city-plaza-study.svg).
- [x] Orçamento Gemini adicional autorizado em 28/12: no máximo duas chamadas (2/2 usadas para o primeiro estudo da praça em [city-plaza-gemini-02.png](../Frontend/art-source/mockups/city-plaza-gemini-02.png)).
- [x] Orçamento Gemini para a nova direção artística da cidade autorizado em 29/12: até 3 chamadas. Foram usadas 2/3 no traço desenhado à mão da Guilda (estilo mapa vivo isométrico de fantasia medieval): mapa panorâmico completo de Athenodora ([city-map-athenodora-gemini.png](../Frontend/art-source/mockups/city-map-athenodora-gemini.png) → `athenodora-map.webp` / `athenodora-map-mobile.webp`) e close da Praça Central em continuidade direta ([city-plaza-athenodora-gemini.png](../Frontend/art-source/mockups/city-plaza-athenodora-gemini.png) → `plaza.webp` / `plaza-mobile.webp`). Nenhuma outra geração deve ser feita sem nova autorização.

## Fatia 1: navegar sem arte nova

Com blocos simples no lugar das cenas, para testar o caminho antes de gastar com arte.

- [x] Estender `GUILD_ROOMS` com área, estado e cena, mantendo a ordem e as rotas atuais (6, 8).
- [x] Mapa da cidade que abre de qualquer tela e vai direto ao lugar (3).
- [x] Lista simples dos lugares, por teclado e leitor de tela (5).
- [x] Prédio "em construção", sem botão morto nem promessa de data (7).
- [x] Medir os toques até cada tela diária, antes e depois: no máximo 2 (4).
- [x] Atalhos Alt+número, H e C, busca e links diretos continuam funcionando (4).

**Contagem de toques da Fatia 1** (pelos controles de navegação; validação presencial/responsiva ainda pendente):

| Fluxo                                               | Antes                                     | Depois                                              |
| --------------------------------------------------- | ----------------------------------------- | --------------------------------------------------- |
| Desktop: abrir destino pela navegação existente     | 1 toque; as rotas diretas não mudam       | 1 toque; continuam disponíveis sem passar pelo mapa |
| Celular: abas visíveis da PhoneBar                  | 1 toque                                   | 1 toque; continuam disponíveis sem passar pelo mapa |
| Celular: destino agrupado em "Mais"                 | 2 toques (abrir "Mais", escolher destino) | 2 toques; o fluxo existente é preservado            |
| Abrir um destino a partir do mapa, em qualquer tela | Não disponível                            | 2 toques (abrir o mapa global, escolher destino)    |
| Abrir a praça diretamente do Saguão                 | Não disponível                            | 1 toque no desktop ou celular                       |

**Parada:** usar por alguns dias. Se o mapa atrapalhar, ajustar aqui, antes da arte.

## Fatia 2: praça

- [x] Estudo da praça em uma imagem, para aprovar estilo e posição dos prédios (11, 12).
- [x] Cena responsiva da praça usando a imagem gerada via Gemini, preservando o arranjo aprovado dos lugares (2, 11).
- [x] Porta no Saguão com ida, volta, transição e som, em componente próprio (1).
- [x] Luz conforme a hora local real (2).
- [x] Cena carregada só ao abrir a rota, com modo leve e "reduzir movimento" (13).

## Fatia 3: portão e vida

- [x] Portão da cidade (`/city/gate`) leva para fora dos muros com o Mapa da Campanha, trilha da Aventura, lugares desbloqueados e Mapa de Destinos; o Salão de Crônicas permanece exclusivamente dentro da Guilda (9).
- [x] Marcas da campanha na praça, limitadas às regiões alcançadas e aos marcos conquistados (9).
- [x] Poucos habitantes em movimento, com o motor de bonecos do Saguão (2).
- [x] Entrada guiada em até 3 passos, que pode ser pulada (10).

## Fechamento

- [x] ADR-024 revisada com o que mudou: catálogo, rotas, camadas e regra dos 2 toques (14).
- [x] Testes unitários direcionados de navegação e praça (37 testes em 5 arquivos).
- [x] Build de produção do `Frontend` com a imagem Gemini e seus recursos visuais.
- [x] Typecheck do `Frontend`.
- [ ] QA em desktop e celular, a partir de 360px, inclusive no notebook com Intel HD 520 (13, 15).
- [x] Tabela da Fase 17A em `REQUISITOS.md` atualizada.

**Validação parcial (29/12/2026):**

- Polimento inicial (PR `#199`): Portão aberto no catálogo e no mapa `/city` (sem duplicar `/chronicles` na `GuildRoomNav`), `CityMapAccess` oculto no Modo Foco e em `/city` e realocado acima da `PhoneBar` no celular.
- Nova direção visual de Athenodora (PR `#203`): `/city` ganhou mapa isométrico ilustrado interativo (`athenodora-map.webp` / `athenodora-map-mobile.webp`) e `/city/plaza` recebeu nova ilustração em continuidade 1:1 (`plaza.webp` / `plaza-mobile.webp`).
- Separação limpa Guilda × Cidade, mapa tela cheia e tela do Portão (`/city/gate`): `/city` abre em tela cheia (`100dvh`) apenas com o mapa ilustrado dos **7 marcos da Cidade** (`Guilda`, `Praça Central`, `Portão` e os 4 prédios em obra, com hover animado em silhueta + card flutuante e botão **Lista** para alternar à lista acessível das 8 salas dentro da Guilda + lugares da Cidade); o **Portão** agora abre `/city/gate` (**Fora dos Muros**) com `CampaignMap`, regiões alcançadas, marcos, `AdventureMap`, `AdventurePlaces`, viagem entre regiões e `DestinyMap`. QA visual em Chrome/aparelho real e no notebook com Intel HD 520 continua pendente (item 15).
