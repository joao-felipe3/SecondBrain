# Fase 17: avisos com o app fechado (itens 16, 30 e 31)

Os avisos chegam no celular com o app fechado, e a Galaxy Fit3 mostra os mesmos, com vibração. A decisão está na
[ADR-041](adr/041-notices-with-the-app-closed.md).

Testado em 26/12/2026 com dois navegadores Chrome e o push de verdade, num servidor de teste. **Não** foi testado num celular nem com a Fit3.

## O que avisa

As escolhas ficam em **Configurações → Avisos → Com o app fechado**. "Silenciar notificações", no alto da mesma tela, cala tudo.

| Aviso                            | Quando                                                      | Onde se escolhe                                                   | Toca no horário de silêncio | No modo privado             |
| -------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------- | :-------------------------: | --------------------------- |
| Fim do foco e da pausa           | No fim de cada um                                           | Fim do foco e da pausa                                            |             Sim             | Igual: não cita a missão    |
| Pausa no foco longo              | Por volta de 80 min sem parar, ou no ritmo aprendido        | A mesma opção, e "Sugerir uma pausa no foco longo", na seção Jogo |             Sim             | Igual                       |
| Âncora da rotina                 | No começo dela                                              | Não avisar, só as que têm tarefa presa (padrão) ou todas          |             Sim             | O nome dela e só a contagem |
| Regra com hora e aviso adiado    | Na hora marcada, e quando o adiamento vence                 | Vigília e Guardião                                                |             Sim             | "Toque para ver no app."    |
| Distração, fonte e cota          | Quando o Guardião vê, ou quando a cota chega perto ou acaba | Vigília e Guardião                                                |             Não             | "Aviso da cota de hoje."    |
| Lembretes, prazos e o fim do dia | Já chegavam: ver a [Fase 17B](FASE-17B-CHECKLIST.md)        | Em cada tarefa, e em Prazos e foco                                |      Só os prazos não       | Sem o nome da missão        |

Um aviso com mais de 10 minutos de atraso não sai. Isso só acontece se o servidor estava desligado na hora.

## Botões no aviso (item 31)

O Chrome mostra no máximo dois botões por aviso.

| Aviso                         | Botões                    | O que fazem                                                |
| ----------------------------- | ------------------------- | ---------------------------------------------------------- |
| Fim do foco e do sprint       | "Concluí" e "Mais 10 min" | Conclui a missão; ou troca a pausa por um sprint de 10 min |
| Fim da pausa                  | "Mais 10 min"             | Mais 10 min de pausa                                       |
| Pausa no foco longo           | "Pausar" e "Mais 10 min"  | Para o relógio; ou sugere de novo em 10 min                |
| Regra com hora e aviso adiado | "Concluí" e "Mais 10 min" | Fecha o aviso; ou avisa de novo em 10 min                  |
| Âncora da rotina              | "Concluí" e "Mais 10 min" | Marca a âncora; ou avisa de novo em 10 min                 |
| Lembrete de tarefa            | "Concluir" e "Adiar 1 h"  | Como antes (Fase 17B)                                      |

- "Concluí" funciona de qualquer aparelho, sem abrir o app.
- "Mais 10 min" do foco e "Pausar" mexem no relógio, que vive no app: o toque abre o app. O "Mais 10 min" do foco só aparece no aparelho
  que está contando.
- A nota de esforço (1 a 5) não cabe em dois botões e continua no app. O Bloco Maker não tem botões.
- **Testado em 27/12/2026** no Moto Edge 50 Pro com a Galaxy Fit3: o aviso chega com a tela bloqueada (foi preciso liberar a bateria e as
  notificações no Android), mas a Fit3 **não oferece os botões**. Eles ficam no aviso do celular.
- O widget do Android, a saída prevista para esse caso, depende do app nativo (item 17). Por isso o item 31 continua em aberto.

## O que mudou junto

- As opções do app fechado saíram da seção Jogo e foram para Avisos.
- Um aviso da Vigília sem resposta há mais de uma hora dá lugar ao próximo do mesmo tipo. Antes ele segurava todos os seguintes.
- O cartão novo da Vigília aparece sozinho no app aberto, sem precisar abrir a janela dela.
- O nome de um vencimento não aparece mais na notificação com o modo privado ligado.
- "O que você fez sem internet já está no servidor" só aparece quando algo esperou de verdade pela conexão.

## Limites conhecidos

- Com os avisos ligados em dois aparelhos, o foco feito em um avisa nos dois.
- No computador com os avisos ligados no navegador, a cota aparece na janela do Guardião e também na notificação.
- A pausa do foco longo mostra o cartão no app e a notificação.
- O cronômetro de um aparelho visto em outro continua no item 21.

## QA

Antes: atualizar o app de casa, abrir no celular **Configurações → Avisos**, ligar "Avisar também com o app fechado" e salvar. Na Fit3, abrir
o **Galaxy Wearable → Configurações da pulseira → Notificações → Notificações do app** e ligar o SecondBrain (ou o Chrome, se ele não
aparecer na lista).

- [ ] "Enviar teste": chega no celular e na Fit3, com vibração
- [ ] Começar um Sprint de 2 min no celular e bloquear a tela: "Sprint feito" chega nos dois
- [ ] Começar um foco no computador, com o app fechado no celular: o fim chega no celular
- [ ] Um foco de 25 min com a tela bloqueada: chega "Pomodoro completo" e, depois da pausa, "Pausa terminada"
- [ ] Prender uma tarefa a uma âncora que ainda vai começar: o aviso chega no começo dela, e o toque abre a âncora
- [ ] Criar na Vigília uma regra com hora para daqui a uns minutos e fechar o app: ela chega na hora
- [ ] Adiar essa regra por 1 h no app: ela volta uma hora depois
- [ ] Um foco longo, sem parar: a sugestão de pausa chega por volta de 80 min
- [ ] Ligar o modo privado: a âncora mostra só a contagem, e a regra, "Toque para ver no app."
- [ ] Desligar cada opção, e depois "Silenciar notificações": o aviso correspondente para de chegar
- [ ] No fim de um sprint de 2 min, ver se os dois botões aparecem no celular **e na Fit3**
- [ ] Tocar "Concluí" com o app fechado: a missão aparece concluída ao abrir
- [ ] Tocar "Mais 10 min": o app abre com 10 minutos no relógio
- [ ] Tocar "Mais 10 min" numa âncora: ela avisa de novo 10 minutos depois
