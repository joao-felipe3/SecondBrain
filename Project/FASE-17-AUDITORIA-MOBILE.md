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
