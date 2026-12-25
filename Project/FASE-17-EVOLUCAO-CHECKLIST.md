# Fase 17: tela Evolução (item 3)

Gráficos do que você já registrou, comparados só com o seu próprio passado. Sem nota, moeda, sequência nem IA.

Desde o [ADR-038](adr/038-rooms-by-purpose.md) é uma sala: abre pela barra de salas (Alt+8), pela placa **Evolução** do Gabinete do
Dia ou, no celular, por **Mais → Evolução**.

Testado em 23/12/2026 no Chrome (1440, 1920, 390 e 360 px de largura, e celular deitado), com um banco em memória. **Não** foi
testado num celular de verdade nem com os seus dados.

## Etapas

| Etapa      | O que mostra                                                                          | Situação |
| ---------- | ------------------------------------------------------------------------------------- | -------- |
| 1. Tempo   | Horas por semana, para onde foi o tempo (projeto ou tipo) e quanto cada projeto andou | Pronta   |
| 2. Foco    | O que mais atrapalha, em que horários, que duração funciona, energia do dia           | Pronta   |
| 3. Tarefas | Se você prevê melhor, onde as tarefas travam e quais estão fora da medida             | Pronta   |

As visões que vieram da gaveta "Diário, Flow & Viés" do Gabinete:

- **Ritmo**: "Estou seguindo o meu plano?" e "Estou me cobrando demais?"
- **Sobre mim**: o que se repete, as suas técnicas, o que ajuda a destravar e o que o app já sabe
- **Sessões**: o que você fez, com a nota de cada sessão (o que já ficou pronto mudou para o Salão de Crônicas)
- Em **Tarefas**: "Onde eu mais erro a previsão?" e "Que tarefas estão fora da medida?"

## Como os números são feitos

- Só entram **semanas inteiras**, de segunda a domingo. A semana em curso e a primeira, se começou no meio, ficam de fora.
- **Missões** são as tarefas comuns e o foco sem tarefa; **Manutenção** são os cuidados da rotina.
- **Seu normal** é a semana do meio entre as últimas 26. Aparece depois de 4 semanas.
- A comparação "antes" só aparece quando o histórico cobre o período anterior inteiro. Como as sessões são gravadas desde
  03/12/2026, a de 4 semanas chega em fevereiro.
- Em "1 ano", cada coluna é a média por semana de 4 semanas.
- O frasco usa a mesma conta da página **Ritmo & Prazo** do projeto. Projeto de rotina, arquivado ou concluído não aparece, e o
  que não tem horas previstas é só citado.

### Aba Foco

Cada gráfico tem um mínimo. Abaixo dele aparece "Ainda não sei" e o que falta.

- **O que mais atrapalha, Interrupções**: o que você anota no Bloco Maker e o motivo ao trocar de tarefa no meio de uma sessão.
  Mínimo: 8. O foco comum não tem onde anotar uma interrupção.
- **O que mais atrapalha, Telas** e **horários de distração**: só o que o Guardião viu no computador. O celular não entra.
  Contam a partir da primeira semana inteira com o Guardião.
- **Em que horários**: minutos por semana, em média. Mínimo: 4 semanas. A madrugada (0 às 6h) só aparece se tiver algo.
- **Que duração funciona**: sessões que chegaram ao fim do tempo escolhido. Mínimo: 8 sessões em duas durações.
- **A energia pesa**: a energia que você responde na Vigília, contra o foco daquele dia. Mínimo: 15 dias respondidos e 3 dias em
  dois níveis. Mostra o que aconteceu junto, não a causa.

### Aba Tarefas

- **Estou prevendo melhor**: tempo registrado dividido pelo previsto, na semana em que a missão terminou. Conta o tempo da tarefa
  inteira. Mínimo: 10 missões com previsão e tempo registrado. Rotina não entra, nem o que você marcou como "Foi só desta vez".
- **Perto do previsto**: até 25% a mais ou a menos. Existe porque a soma esconde um erro para mais e outro para menos.
- Uma tarefa em que você trabalhou sem o relógio, ou antes de 03/12/2026, parece mais rápida do que foi.
- **Onde travam**: respostas da conversa curta do "Encerrar o dia". Mínimo: 6.
- **O que ajuda**: o que você disse que ajudou, nessas conversas e na ajuda para começar uma tarefa adiada, como no Espelho.
  Mínimo: 6. O que você só quer tentar na próxima não conta. Fica em "Sobre mim", nas mesmas semanas escolhidas em Tempo.

## QA

- [ ] Abrir pela barra de salas e pela placa Evolução do Gabinete: a oficina aparece com os seus dados
- [ ] As cores da sala combinam com as das outras
- [ ] Tocar na linha do plano, no Gabinete: abre direto na visão Ritmo
- [ ] Dar nota a uma sessão, aplicar uma correção de previsão e escrever uma técnica: continuam lá ao voltar
- [ ] A placa Recomeço só aparece no Gabinete em dia de marco
- [ ] Trocar entre 4 semanas, 12 semanas e 1 ano: o tempo muda e os frascos continuam os mesmos
- [ ] Conferir uma semana com a visão Sessões: as horas batem
- [ ] Conferir um frasco com a página Ritmo & Prazo do mesmo projeto
- [ ] Passar o mouse ou tocar numa coluna, espada e frasco: a dica aparece inteira na tela
- [ ] Abrir a aba Foco: os quatro gráficos aparecem, ou dizem o que falta
- [ ] Trocar Interrupções/Telas e Foco/Distração: o gráfico e a frase mudam juntos
- [ ] Conferir se "Em que horários?" bate com a sua rotina
- [ ] Abrir a aba Tarefas: os dois gráficos e as duas listas aparecem, ou dizem o que falta
- [ ] Conferir uma tarefa terminada: o previsto e o real da semana dela fazem sentido
- [ ] No celular, abrir por Mais → Evolução e rolar até o fim sem nada cortado
