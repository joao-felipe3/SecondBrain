# Fase 17, itens 11 e 14: auditoria do celular

Feita em 27/12/2026 num celular **simulado** (Chrome do computador, 360×740 e 390×844, com toque), com o servidor de
teste em memória. Os dois itens **continuam em aberto**: falta o que só dá para ver num aparelho de verdade.

## O que ficou de fora

- **Safari no iPhone:** não há aparelho.
- **App nativo:** não existe (itens 17 e 18). O "app" de hoje é o site instalado.
- **Chrome do Android de verdade:** nesta auditoria não. Os avisos foram testados à parte no Moto Edge 50 Pro.
- **Ações:** as telas foram abertas e medidas (largura, alvos de toque, letra, erros). Salvar, arrastar e concluir não
  foram repetidos aqui; estão nas listas de QA de cada fase.
- **Recursos com IA:** a IA ficou desligada no teste.

## Matriz

Status: **abre** (a tela monta, sem rolagem lateral e sem erro), **ressalva** (número da pendência), **não testado**.

| Fase    | Funcionalidade                                         | No celular simulado                 |
| ------- | ------------------------------------------------------ | ----------------------------------- |
| 0, 2    | Mural (colunas, busca), contrato novo e aberto         | ressalva (P3, P4)                   |
| 0, 1    | Lista de projetos e livro do projeto (visão geral)     | abre                                |
| 1, 8    | WBS, SMART, PERT, ondas, riscos e criação com IA       | não testado                         |
| 2       | Hábitos                                                | abre                                |
| 3, 7    | Arquitetura e eventos                                  | sem tela                            |
| 4       | Saguão                                                 | ressalva (P1, P2)                   |
| 5       | Agenda: mês e dia                                      | abre                                |
| 5       | Busca global, anotação rápida, nota nova               | abre                                |
| 5       | Relógio de Foco e foco em andamento                    | abre                                |
| 6       | Taverna, recompensas e biblioteca de loot              | abre                                |
| 9       | Meu dia, rotina e encerrar o dia                       | abre (tinha um defeito, ver abaixo) |
| 10      | Combate na tela de foco                                | abre                                |
| 10      | Narrativa (Bardo, Mestre) e aventura                   | só as abas das Crônicas             |
| 11, 13  | Ajustes de vigília; o Guardião é do computador         | abre (ajustes)                      |
| 12      | Revisão semanal, check-in de energia                   | abre                                |
| 14      | Ficha do herói (Hoje, Vitais, Jornada, Herói, Alertas) | abre                                |
| 15, 15B | Evolução                                               | abre (só a aba Tempo)               |
| 16      | Game Master e memória semântica                        | não testado                         |
| 17      | Instalar, sem conexão, avisos com o app fechado        | testados nas listas próprias        |

## Corrigido nesta auditoria

- **Alertas de risco deixavam de ser criados, em silêncio** (vale também no computador): com mais de 12 h livres no
  dia, o app devolvia `capacityMinutes` acima de 720 e o servidor recusava o pedido. O limite passou a ser o dia inteiro.
- Alvos de toque menores que 44 px no Mural, na Agenda, nas Crônicas, na Evolução e no "Ver tudo" do Saguão.
- "Em combate" ficava coberto pelo contador, e o texto de busca do Mural aparecia cortado.
- Na Evolução, os painéis pulavam quando a data do período chegava (CLS 0,18).
- A cena de combate começa simplificada em celular fraco ou com economia de dados (4 núcleos ou 4 GB para baixo).

## Pendências

| Nº  | O que                                                                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------ |
| P1  | No Saguão, vários avisos juntos cobrem metade da tela até sumirem.                                                 |
| P2  | Primeira abertura do Saguão pesada: ver o item 14.                                                                 |
| P3  | No contrato aberto, um título longo fica cortado em duas linhas, com rolagem dentro do campo.                      |
| P4  | Alguns textos do Mural têm 9 a 10 px (nível, contador de colunas, dica de arrastar).                               |
| P5  | Alguns alvos ainda ficam abaixo de 44 px: "Filtros" da Agenda, "Expandir guia cognitivo" e dois campos de Ajustes. |
| P6  | Testar no iPhone e num Android de verdade, com as ações.                                                           |

## Item 14: desempenho

Medido com rede 4G simulada (9 Mbps, 150 ms) e processador 4 vezes mais lento. São números de laboratório: servem para
comparar, não substituem a medida no aparelho.

| O que                                    | Resultado                        | Meta usual    |
| ---------------------------------------- | -------------------------------- | ------------- |
| Saguão, primeira abertura sem nada salvo | maior conteúdo em 4,3 a 7 s      | até 2,5 s     |
| Download dessa abertura                  | cerca de 4 MB, 2,9 MB de imagens | sem meta fixa |
| Outras salas, com o app já em cache      | 0,7 a 3 s                        | até 2,5 s     |
| Saltos de layout (CLS)                   | 0,05 nas salas, 0,12 na Evolução | até 0,1       |

- A maior imagem é a cena inteira do Saguão (1,8 MB), usada pelo palco vivo do celular. Reduzir o arquivo deixaria a
  cena borrada, porque o recorte mostrado é muito ampliado. Um recorte próprio para o celular é trabalho de arte.
- A tela "Preparando a Guilda" cobre a espera: a primeira pintura é em menos de 2 s.
- **Modo leve:** o Saguão já desliga partículas e anima a 24 quadros em aparelho fraco; o combate agora começa
  simplificado. Os baús 3D e a esfera armilar não carregam nas salas do celular.
- Falta medir a fluidez num aparelho fraco de verdade.

## Segunda passada: 28/12/2026

Mesmo método (celular simulado de 360×740, servidor em memória, IA desligada e sem rede externa), já com o código do dia.

**Telas que antes não tinham sido testadas:** os onze capítulos do livro do projeto (visão geral, SMART, EAP e ondas,
equilíbrio da jornada, metas por ano, ritmo e prazo, cronograma, dependências, riscos, fontes e conversa), a cena com o
Mestre e as abas de Ajustes. Todas abrem sem rolagem lateral e sem erro. O projeto de teste tinha só tarefas com
dependências: WBS, SMART, ondas e riscos foram vistos **vazios**, e nada gerado por IA foi testado.

**Corrigido:**

- P1: no celular, só o aviso mais novo mostra o texto inteiro; os anteriores ficam numa linha.
- P3: o título do contrato aparece inteiro, sem rolagem dentro do campo.
- P4: os textos abaixo de 11 px que a medida achou (nível do herói, legenda do deslizar, atos da jornada, "Limpar").
- P5: os alvos abaixo de 44 px que a medida achou (botões do contrato e do Mural, graus de prioridade e dificuldade,
  controles de Ajustes, conversa do projeto, Curva S).
- A Agenda, as Crônicas e o Gabinete pediam na espera imagens que não existem (`calendar`, `chronicles` e `day`); um
  teste confere agora que os recortes pedidos existem.

A medida ainda aponta o fecho do grimório no Saguão: o desenho tem 30 px de altura, mas a área de toque é ampliada por
um elemento invisível e passa de 44 px.

**Continua em aberto:** P2 (primeira abertura do Saguão, item 14) e P6 (testar num Android de verdade, com as ações).

## No aparelho: 28/12/2026

Chrome do Android no Moto Edge 50 Pro (433×846), pela depuração sem fio, com o mesmo servidor de teste em memória
(`adb reverse`). Só abertura e medida das telas; salvar, arrastar e concluir não foram repetidos, e o app instalado não
foi testado.

- Apareceram alvos abaixo de 44 px que a passada simulada não tinha repetido (Agenda, incluindo "Filtros", Gabinete,
  Crônicas e anotação rápida do Saguão). Corrigidos; na segunda medida só sobra o fecho do grimório, explicado acima.
- Saguão sem nada salvo, três vezes: maior conteúdo em 1,9 a 2,2 s, saltos de layout de 0,05, 4,1 MB baixados. A rede
  era a local, então **não** vale como medida de 4G.
- Fluidez nas salas em torno de 45 quadros por segundo. Na primeira volta a Evolução caiu para 25; na segunda não.

## Fechamento: 30/12/2026

A pessoa percorreu o app instalado no Moto Edge 50 Pro pelo [roteiro de QA](FASE-17-ROTEIRO-QA-CELULAR.md) e aprovou
todos os passos. A única falha apontada: "Um dia e lixeira" ficava escondido no fim dos filtros do Mural, e ganhou um
botão no cabeçalho. No Chrome do Android as ações não foram repetidas; lá valem as passadas de abertura e medida acima.
