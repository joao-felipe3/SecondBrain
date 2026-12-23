# Fase 17: telas no celular (itens 11 a 14)

Em 23/12/2026 as telas do celular foram refeitas: o cenário virou uma faixa no alto de cada sala e o conteúdo vem embaixo,
numa coluna só, com uma barra fixa (Saguão, Mural, Foco, Agenda, Mais). No computador as salas pintadas continuam iguais.

Testado no Chrome com um celular simulado de 360 × 740, 390 × 844 e 740 × 360 (deitado), toque ligado e dados de teste
num banco em memória. **Não** foi testado num aparelho de verdade.

O que ficou sem decidir está em [FASE-17-MOBILE-PENDENCIAS.md](FASE-17-MOBILE-PENDENCIAS.md).

## O que mudou em cada tela

| Tela                  | Como ficou no celular                                                                                       |
| --------------------- | ----------------------------------------------------------------------------------------------------------- |
| Barra de baixo        | Saguão, Mural, Foco (com o relógio), Agenda e Mais (busca, Descarga, outras salas, herói, revisão, ajustes) |
| Saguão                | Data, próxima missão com "Começar foco", atalhos e o resumo do mural                                        |
| Mural                 | Abas Contratos, Em combate e Vitórias; uma missão por linha                                                 |
| Contrato              | Folha inteira, com a situação no alto; o que é menos usado fica em "Mais detalhes"                          |
| Meu dia               | Capacidade, missões sem horário, janelas livres; encerrar e distribuir no pé                                |
| Projetos e livro      | Um livro por linha; dentro, uma página por vez, que lê e edita na mesma folha                               |
| Agenda                | O mês em cima e as missões do dia escolhido logo abaixo; filtros na linha do título                         |
| Taverna               | Moedas no alto, uma recompensa por cartão                                                                   |
| Crônicas              | Abas Diário, Memórias, Bardo e Mestre                                                                       |
| Ficha do herói        | Tela inteira, retrato pequeno ao lado do nome, abas numa fita que desliza                                   |
| Revisão, ajustes etc. | Revisão da semana, configurações, recompensas, baú, planejador, peso e guia do jogo ocupam a tela inteira   |
| Foco em tela cheia    | Botões numa linha só (antes cobriam a barra da cena); Execução Guiada em tela inteira                       |

## Etapas

- [x] 1. Barra de baixo, faixa das salas e Mural
- [x] 2. Saguão e Meu dia
- [x] 3. Projetos e livro
- [x] 4. Agenda, Taverna, Crônicas, ficha do herói, revisão da semana e ajustes
- [x] 5. Foco em tela cheia e Execução Guiada
- [x] 6. Peso das imagens (tabela abaixo)
- [ ] 7. Fluidez num aparelho fraco de verdade (item 14)

## Peso das imagens ao abrir a sala

Medido no site de desenvolvimento, com o cache vazio.

| Sala     | Celular | Computador |
| -------- | ------: | ---------: |
| Saguão   |  239 KB |     6,4 MB |
| Mural    |  239 KB |     5,2 MB |
| Projetos |  369 KB |     4,6 MB |
| Agenda   |  239 KB |     4,4 MB |
| Meu dia  |  276 KB |     4,8 MB |

## QA do João (num celular de verdade)

- [ ] Passar pelas cinco opções da barra e pelas do "Mais"
- [ ] Mural: abrir uma missão, mudar a situação e salvar; criar um contrato novo
- [ ] Agenda: escolher outro dia, mudar de mês, filtrar por projeto e concluir uma missão
- [ ] Projetos: abrir um livro, passar as páginas, editar e voltar pelo gesto do celular
- [ ] Meu dia: abrir o Diário e dar nota a uma sessão
- [ ] Taverna: cadastrar uma recompensa e resgatar
- [ ] Crônicas: conversar com o Mestre
- [ ] Foco: começar, entrar na tela cheia, marcar um passo e sair
- [ ] Virar o celular em cada sala
- [ ] No computador: as salas continuam como antes
