# Fase 17: revisão das telas no celular (itens 11 a 14)

Vistoria de 23/12/2026 no Chrome, com um celular simulado de 360 × 740 (em pé) e 740 × 360 (deitado),
toque ligado e dados de teste num banco em memória. **Não** foi feita num aparelho de verdade.

Estados: ✅ funciona · ⚠️ dá para usar, com ressalva · ❌ quebrado.

## Matriz

| Onde                  | Em pé | Deitado | O que a vistoria achou                                                                                                               | Situação   |
| --------------------- | :---: | :-----: | ------------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| Botões flutuantes     |  ❌   |   ❌    | "Descarga" cobria o diário do saguão, "Novo Contrato", listas e janelas                                                              | corrigido  |
| Caixa de Descarga     |  ❌   |   ⚠️    | Abria 126 px para fora da tela: "Fechar", "Capturar" e "Excluir" inalcançáveis                                                       | corrigido  |
| Busca                 |  ❌   |   ❌    | Só abria pelo teclado (`/` ou Ctrl+K)                                                                                                | corrigido  |
| Biblioteca            |  ❌   |   ❌    | Ao abrir direto ou recarregar, sobrava a cena do computador por cima, com botões que não respondiam; no computador, os livros sumiam | corrigido  |
| Aviso da revisão      |  ❌   |   ❌    | Mandava apertar R; o ✕ tinha 11 × 22 px                                                                                              | corrigido  |
| Mural: contrato       |  ❌   |    –    | O lacre cobre o título, "Create/Edit" sai cortado, as setas de aba ficam fora da tela, textos em inglês                              | **aberto** |
| Mural: lista          |  ⚠️   |   ❌    | "Abrir", "Adiar" e recolher com 18 a 27 px; letra de 10 px; deitado, quase não sobra espaço para cartões                             | **aberto** |
| Livro do projeto      |  ❌   |    –    | O livro usa um terço da altura, em duas páginas de ~120 px; "Etapa X de 11" cai sobre as abas                                        | **aberto** |
| Novo projeto          |  ❌   |    –    | Mesmo livro de duas páginas: campos cortados                                                                                         | **aberto** |
| Calendário: filtros   |  ❌   |    –    | O painel abre atrás da grade do mês                                                                                                  | **aberto** |
| Calendário: mês e dia |  ✅   |   ✅    | "Fechar" do dia com 24 px de largura                                                                                                 | **aberto** |
| Revisão da semana     |  ⚠️   |    –    | Os nomes das seis etapas ficam uns sobre os outros                                                                                   | **aberto** |
| Saguão                |  ⚠️   |   ⚠️    | "10 em fúria" e "Crônicas" sem estilo e desalinhados na placa                                                                        | **aberto** |
| Gabinete do Dia       |  ✅   |   ✅    | "Depois" com 24 px de altura                                                                                                         | **aberto** |
| Fechar o dia          |  ⚠️   |    –    | ✕ com 15 × 26 px; fichas e botões com 30 px                                                                                          | **aberto** |
| Ficha do herói        |  ⚠️   |    –    | O retrato toma metade da tela; abas e ✕ com 28 a 31 px                                                                               | **aberto** |
| Configurações         |  ⚠️   |    –    | Textos de ajuda com linhas coladas; botões de 28 a 38 px                                                                             | **aberto** |
| Foco (painel)         |  ✅   |    –    | Abas e humor com 29 a 32 px                                                                                                          | **aberto** |
| Taverna e recompensas |  ✅   |   ✅    | "Cadastrar recompensas" com 22 px de altura                                                                                          | **aberto** |
| Biblioteca de loot    |  ✅   |    –    | Nada quebrado                                                                                                                        | –          |
| Salão de Crônicas     |  ✅   |   ✅    | "Tudo" e "Memórias" com 26 px de altura                                                                                              | **aberto** |

"–" na coluna Deitado: ainda não visto.

## Etapa 1: o que aparece em todas as salas

- [x] Descarga e Buscar entram no botão redondo das salas; no saguão, um botão próprio traz só as duas.
- [x] A Descarga abre como folha na largura da tela, com botões de 44 px.
- [x] Com uma janela aberta, Foco, Vigília e o botão das salas saem da frente.
- [x] Deitado, os botões descem e o menu vira três colunas.
- [x] Biblioteca sem a cena de computador por cima; no computador, recarregar volta a mostrar os livros.
- [x] Aviso da revisão semanal diz onde tocar, e o ✕ tem 44 px.

## Próximas etapas (uma de cada vez, com o ok do João)

- [ ] 2. Mural: contrato aberto, novo contrato e lista
- [ ] 3. Livro do projeto e novo projeto: uma página por vez, na altura toda
- [ ] 4. Calendário (filtros e revisão da semana), Saguão (placa) e Gabinete do Dia
- [ ] 5. Ficha do herói, configurações, Foco, Taverna e Crônicas: tamanho dos toques
- [ ] 6. Arrastar com o dedo e tela cheia do Foco: ainda não testados
- [ ] 7. Aparelhos fracos (item 14): medir carregamento e animações

## QA do João (num celular de verdade)

- [ ] Abrir a Descarga pelo menu, em qualquer sala, e guardar um pensamento
- [ ] Buscar uma tarefa pelo menu
- [ ] Recarregar a Biblioteca: tocar em "+ Novo Tomo" abre o livro
- [ ] Virar o celular em cada sala
