# ADR-038: Cada sala responde a uma pergunta

- **Status**: 📝 Proposto (24/12/2026)
- **Domínio**: Frontend

## Contexto

O Gabinete do Dia está sobrecarregado, e a Taverna e o Salão de Crônicas são pouco usados. O código mostra o motivo: o Gabinete
juntou dois momentos, **decidir o agora** e **olhar para trás**.

- **Gabinete:** além do dia, da rotina e do encerramento, tem a gaveta "Diário, Flow & Viés", com 6 abas: Sessões, Plano, Padrões,
  Carga, Progresso & Diário e Flow & Viés. A bancada leva ainda ao Recomeço e à Torre de Vigília.
- **Crônicas:** diário de vitórias, memórias, Bardo e Mestre. O histórico do trabalho não está ali, e sim na gaveta.
- **Taverna:** loja, passes e baús. Só há motivo para ir quando se quer gastar moedas.
- **Evolução:** sala pronta, com gráficos de tempo, foco e tarefas. No computador só se chega a ela por um link dentro da gaveta.
- **Descanso:** o suspiro de 2 minutos e a caminhada de 10 existem, mas só abrem pela ficha do herói ou por um alerta.

## Decisão proposta

Cada sala responde a uma pergunta. **A gaveta inteira vira uma tela só dela**, escolha da pessoa em 24/12/2026. Essa tela é a
Evolução, que já existe e já olha para trás: criar outra ao lado deixaria duas salas com o mesmo assunto.

| Sala                  | Pergunta                        | Muda                                                                                |
| --------------------- | ------------------------------- | ----------------------------------------------------------------------------------- |
| **Gabinete do Dia**   | O que faço agora?               | A gaveta sai. Ficam o dia, a rotina, a sugestão da noite, o foco e "Encerrar o dia" |
| **Evolução**          | Como estou indo?                | Entra na barra de salas e recebe o que era da gaveta                                |
| **Salão de Crônicas** | O que aconteceu?                | Recebe a linha do tempo, junto do Diário de Aventuras                               |
| **Sala de Campanhas** | O que vem nas próximas semanas? | A Revisão da semana continua abrindo o plano, agora na Evolução                     |
| **Taverna**           | Como descanso?                  | Mostra o suspiro e a caminhada ao lado da loja e dos passes                         |

Mural, Biblioteca e Saguão não mudam.

### Para onde vai cada aba da gaveta

A Evolução passa de 3 para 6 visões. As três novas são **Ritmo**, **Sobre mim** e **Sessões**.

| Aba de hoje        | Destino                                                                                                   |
| ------------------ | --------------------------------------------------------------------------------------------------------- |
| Sessões            | Visão "Sessões"                                                                                           |
| Plano              | Visão "Ritmo", aberta também pela linha do Gabinete e pela Revisão da semana                              |
| Carga              | Visão "Ritmo", com a semana leve. O tempo por tipo sai, porque a visão "Tempo" já mostra                  |
| Padrões            | Visão "Sobre mim", com as técnicas, o placar da ajuda para começar e o que o app já sabe                  |
| Flow & Viés        | Visão "Tarefas", junto de "Estou prevendo melhor?"                                                        |
| Progresso & Diário | A linha do tempo vai para Crônicas. O resto já existe: projetos na Evolução e sequência na ficha do herói |

O período (4 semanas, 12 semanas, 1 ano) só aparece nas visões que o usam: Tempo, Foco e Tarefas.

### Recomeço

Sai da bancada e aparece só quando há um marco, como uma segunda-feira ou o começo do mês, no aviso que já existe.

### Regras

- **O Gabinete avisa, não hospeda.** Se algo importa hoje, aparece uma linha com o caminho ("Semana 2 de 4"), uma de cada vez.
- **Nada some.** Cada função muda de lugar inteira. Na bancada, a placa da gaveta passa a levar à Evolução.
- **Ninguém anda mais.** O que se usa todo dia continua a no máximo 2 toques, no computador e no celular.
- **A Taverna é pausa.** Não recebe tarefa, número nem cobrança. O sucesso dela é ajudar no descanso, não ser muito aberta.
- **O jogo continua secundário.** Mudar de sala não dá XP nem cria obrigação.

## O que isso muda nos requisitos

- **Fase 17B, item 21 (modo simples).** Hoje pede que Crônicas suma com o jogo desligado. Com o histórico do trabalho lá, a sala
  fica e perde só o Bardo, o Mestre e as entradas do jogo. A Taverna continua sumindo, e o descanso segue na ficha e nos alertas.
  A pessoa aprovou em 24/12/2026.
- **Fase 17A, item 9.** O portão da cidade leva às Crônicas. Continua valendo, desde que a sala também fique na barra.
- **[ADR-031](031-cycle-plan.md).** O plano deixa de morar na gaveta. As regras dele não mudam.

## Ordem

1. **A gaveta vira tela.** A Evolução entra na barra com as visões novas, e o Gabinete perde a gaveta e a placa do Recomeço. A linha
   do tempo fica no fim de "Sessões" até a etapa 2.
2. **Linha do tempo em Crônicas**, que passa a continuar visível no modo simples. As folhas pintadas são pequenas: precisa de um
   desenho de tela antes.
3. **Descanso na Taverna.** Também depende de achar lugar na cena pintada.

Cada etapa funciona sozinha, e dá para parar em qualquer uma. Os arquivos do Gabinete estão em mudança em outra branch (Fase 17B), e
por isso o código começa depois que ela entrar na `main`.

## Consequências

- A barra passa a ter 8 salas. A Evolução entra no fim, com Alt+8, para nenhum atalho atual mudar.
- As cores das abas foram feitas para a gaveta. Cada painel passa a usar a pedra e o ferro da Evolução, com botões de 44px.
- Seis visões não cabem numa linha no celular: viram duas fileiras de três.
- Backend, rotas da API e dados não mudam. O endereço de cada sala também não.

## Alternativas

- **Só reorganizar a gaveta em menos abas.** Mais barato, mas o Gabinete continua com dois assuntos, e a Evolução, escondida.
- **Espalhar a gaveta por três salas**, a primeira versão desta proposta. Cada parte ficaria mais difícil de achar.
- **Levar tudo para Crônicas.** Uma sala lotada no lugar de outra, e números longe dos gráficos que já existem.
- **Dar mais funções à Taverna** para ela ser usada. Colocaria trabalho no lugar da pausa e o jogo para disputar com o app.

## Em aberto

1. "O que me ajuda a destravar?" (Tarefas) e "Que ajuda para começar funciona?" (Sobre mim) são parecidas. Juntar as duas?
2. A Torre de Vigília precisa de duas entradas no Gabinete, a gaveta da mesa e a placa da bancada?

## Validação

- Teste de cada painel na sala nova, e da barra e dos atalhos de teclado.
- Telas em 1920×940, 1440×900, 1280×1000 e no celular a partir de 360px.
- Uma semana de uso depois da etapa 1, antes de seguir: ficou mais fácil decidir o que fazer ao abrir o Gabinete?
