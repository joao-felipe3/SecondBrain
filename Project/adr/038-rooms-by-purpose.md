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

Cada sala responde a uma pergunta. O que não ajuda a responder muda de sala.

| Sala                  | Pergunta                        | Muda                                                                                        |
| --------------------- | ------------------------------- | ------------------------------------------------------------------------------------------- |
| **Gabinete do Dia**   | O que faço agora?               | A gaveta sai. Ficam o dia, a rotina, a sugestão da noite, o foco e "Encerrar o dia"         |
| **Evolução**          | O que os números dizem?         | Entra na barra de salas. Recebe Carga, Padrões e Flow & Viés                                |
| **Salão de Crônicas** | O que aconteceu?                | Recebe Sessões e a linha do tempo, junto do Diário de Aventuras                             |
| **Sala de Campanhas** | O que vem nas próximas semanas? | Recebe o plano de 4 a 8 semanas, ao lado da Revisão da semana, que já mostra um resumo dele |
| **Taverna**           | Como descanso?                  | Mostra o suspiro e a caminhada ao lado da loja e dos passes                                 |

Mural, Biblioteca e Saguão não mudam.

### Para onde vai cada aba da gaveta

| Aba de hoje        | Destino                                                                                            |
| ------------------ | -------------------------------------------------------------------------------------------------- |
| Sessões            | Crônicas                                                                                           |
| Plano              | Uma janela própria, aberta pela Sala de Campanhas, pela Revisão da semana e pela linha do Gabinete |
| Padrões            | Evolução, numa visão "Sobre mim", com as técnicas e o que o app já sabe da pessoa                  |
| Carga              | Evolução. A oferta de semana leve vai junto                                                        |
| Progresso & Diário | A linha do tempo vai para Crônicas. Sequência, concluídas e projetos avançando vão para Evolução   |
| Flow & Viés        | Evolução, na visão "Tarefas", junto de "Estou prevendo melhor?", que trata do mesmo assunto        |

### Regras

- **O Gabinete avisa, não hospeda.** Se algo importa hoje, aparece uma linha com o caminho ("Semana 2 de 4"), uma de cada vez.
- **Nada some.** Cada função muda de lugar inteira, e a gaveta só sai quando estiver vazia. Uma linha diz para onde foi.
- **Ninguém anda mais.** O que se usa todo dia continua a no máximo 2 toques, no computador e no celular.
- **A Taverna é pausa.** Não recebe tarefa, número nem cobrança. O sucesso dela é ajudar no descanso, não ser muito aberta.
- **O jogo continua secundário.** Mudar de sala não dá XP nem cria obrigação.

## O que isso muda nos requisitos

- **Fase 17B, item 21 (modo simples).** Hoje pede que Crônicas suma com o jogo desligado. Com o histórico do trabalho lá, a sala
  fica e perde só o Bardo, o Mestre e as entradas do jogo. A Taverna continua sumindo, e o descanso segue na ficha e nos alertas.
- **Fase 17A, item 9.** O portão da cidade leva às Crônicas. Continua valendo, desde que a sala também fique na barra.
- **[ADR-031](031-cycle-plan.md).** O plano deixa de morar na gaveta. As regras dele não mudam.

## Ordem

1. **Evolução na barra, com Carga, Padrões e Flow & Viés.** É o maior alívio, usa painéis prontos e não pede arte nova.
2. **Plano em janela própria**, aberto pela Sala de Campanhas.
3. **Sessões e linha do tempo em Crônicas.** As folhas pintadas são pequenas: precisa de um desenho de tela antes. Com esta etapa a
   gaveta fica vazia e sai.
4. **Descanso na Taverna.** Também depende de achar lugar na cena pintada.

Cada etapa funciona sozinha, e dá para parar em qualquer uma. Os arquivos do Gabinete estão em mudança em outra branch (Fase 17B), e
por isso o código começa depois que ela entrar na `main`.

## Consequências

- A barra passa a ter 8 salas. A Evolução entra no fim, com Alt+8, para nenhum atalho atual mudar.
- As cores das abas foram feitas para a gaveta. Cada painel precisa ser vestido de novo para combinar com a sala que o recebe.
- Quem se acostumou com a gaveta vai procurar as abas nela, por isso o aviso de mudança.
- Backend, rotas da API e dados não mudam. O endereço de cada sala também não.

## Alternativas

- **Só reorganizar a gaveta em menos abas.** Mais barato, mas o Gabinete continua com dois assuntos, e a Evolução, escondida.
- **Levar tudo para Crônicas.** Uma sala lotada no lugar de outra, e números longe dos gráficos que já existem.
- **Dar mais funções à Taverna** para ela ser usada. Colocaria trabalho no lugar da pausa e o jogo para disputar com o app.

## Em aberto

1. O que mais incomoda no Gabinete: a gaveta ou a tela principal? Se for a tela principal, a etapa 1 passa a ser ela.
2. O Recomeço fica na bancada ou só aparece quando houver um marco (segunda-feira, começo de mês)?
3. A Torre de Vigília precisa de duas entradas no Gabinete, a gaveta da mesa e a placa da bancada?

## Validação

- Teste de cada painel na sala nova, e da barra e dos atalhos de teclado.
- Telas em 1920×940, 1440×900, 1280×1000 e no celular a partir de 360px.
- Uma semana de uso depois da etapa 1, antes de seguir: ficou mais fácil decidir o que fazer ao abrir o Gabinete?
