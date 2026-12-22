# Fase 17A: checklist da Cidade

**Começa depois da Fase 17 e do release em nuvem.** Branch `feat/phase-17a-city`. Os números entre parênteses são os itens da Fase
17A em [REQUISITOS.md](REQUISITOS.md). O contrato dos lugares está na
[ADR-024](adr/024-progress-suggestions-and-city-places.md).

**Regra da fase:** a cidade não pode deixar nenhum caminho de uso diário mais longo do que é hoje.

## Decidir antes de escrever código

- [ ] Nome da cidade. Orvalho já é a vila da floresta na campanha.
- [ ] Orçamento de arte (12). Nada é gerado com crédito pago antes do seu ok.

## Fatia 1: navegar sem arte nova

Com blocos simples no lugar das cenas, para testar o caminho antes de gastar com arte.

- [ ] Estender `GUILD_ROOMS` com área, estado e cena, mantendo a ordem e as rotas atuais (6, 8).
- [ ] Mapa da cidade que abre de qualquer tela e vai direto ao lugar (3).
- [ ] Lista simples dos lugares, por teclado e leitor de tela (5).
- [ ] Prédio "em construção", sem botão morto nem promessa de data (7).
- [ ] Medir os toques até cada tela diária, antes e depois: no máximo 2 (4).
- [ ] Atalhos Alt+número, H e C, busca e links diretos continuam funcionando (4).

**Parada:** usar por alguns dias. Se o mapa atrapalhar, ajustar aqui, antes da arte.

## Fatia 2: praça

- [ ] Estudo da praça em uma imagem, para aprovar estilo e posição dos prédios (11, 12).
- [ ] Cena da praça em desktop e mobile, no estilo pintado das salas (2, 11).
- [ ] Porta no Saguão com ida, volta, transição e som. `pages/index.vue` já passa de 400 linhas: usar componente próprio (1).
- [ ] Luz conforme a hora real (2).
- [ ] Cena carregada só ao abrir, com modo leve e "reduzir movimento" (13).

## Fatia 3: portão e vida

- [ ] Portão da cidade leva às Crônicas pela rota atual (9).
- [ ] Marcas da campanha na praça, sem revelar região ainda não vista (9).
- [ ] Poucos habitantes em movimento, com o motor de bonecos do Saguão (2).
- [ ] Entrada guiada em até 3 passos, que pode ser pulada (10).

## Fechamento

- [ ] ADR-024 revisada com o que mudou: catálogo, rotas, camadas e regra dos 2 toques (14).
- [ ] Testes de navegação, tipos e build do `Frontend`.
- [ ] QA em desktop e celular, a partir de 360px, inclusive no notebook com Intel HD 520 (13, 15).
- [ ] Tabela da Fase 17A em `REQUISITOS.md` atualizada.
