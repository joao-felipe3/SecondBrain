# Fase 17: roteiro de QA no celular

Uma passada no **app Android** (Moto Edge 50 Pro) cobre a auditoria do item 11 e o QA da maior parte dos itens. São cinco
blocos, e cada um pode ser feito num dia diferente.

**Antes de começar**

- Tailscale ligado.
- O app usa os seus dados de verdade. Para os testes, crie uma missão chamada **Teste QA** e apague no fim.

**Como responder:** por número, por exemplo "1.3 ok" ou "2.4 quebrou: o botão não faz nada". Um print ajuda.

## Bloco 1: volta pelas telas (itens 11, 12, 13 e 3)

Em cada tela, veja três coisas: cabe sem rolar de lado, dá para tocar em tudo com o dedo e nada fica cortado.

| Nº  | Faça                                                                               | Item   |
| --- | ---------------------------------------------------------------------------------- | ------ |
| 1.1 | Saguão: abra, toque nos objetos e abra a ficha do herói                            | 11, 13 |
| 1.2 | Mural: busque, filtre, abra um contrato e mova a missão Teste QA de coluna         | 11, 13 |
| 1.3 | Contrato: passe pelas abas (Geral, Checklist, PERT, Contexto, WOOP) e salve        | 11, 12 |
| 1.4 | Projetos: abra um livro e passe pelos capítulos, incluindo EAP, ondas e cronograma | 11, 12 |
| 1.5 | Agenda: mês e dia; arraste ou mova uma missão de horário                           | 11, 13 |
| 1.6 | Meu dia, rotina e Encerrar o dia                                                   | 11     |
| 1.7 | Taverna e recompensas                                                              | 11     |
| 1.8 | Crônicas e Evolução: olhe os gráficos; dá para ler os números e os rótulos?        | 3, 12  |
| 1.9 | Gabinete (Ajustes): passe por todas as abas                                        | 11, 12 |

## Bloco 2: usar de verdade (itens 4, 9, 42, 43, 44, 46 e 47)

| Nº  | Faça                                                                                                                                                               | Item   |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| 2.1 | Conclua a missão Teste QA. Aparece resposta na hora (animação ou som)?                                                                                             | 4      |
| 2.2 | Toque num "Por que isto?" ou "Por que estes alertas?". A explicação é curta, e dá para desligar a sugestão?                                                        | 9      |
| 2.3 | Monte o plano do dia no celular e abra no computador. Está igual?                                                                                                  | 42     |
| 2.4 | Apague uma missão de teste. No topo do Mural, toque no baú (**Um dia e lixeira**) e restaure                                                                       | 43     |
| 2.5 | Na anotação rápida, capture "Teste QA guardar" e toque em **Um dia**. Ela não deve aparecer no Mural, na Agenda nem na busca, e deve estar em **Um dia e lixeira** | 43, 46 |
| 2.6 | Na ficha da missão e nos Ajustes, há algum campo ou botão que não faz nada?                                                                                        | 44     |
| 2.7 | Algum texto confuso, em inglês ou fora de lugar?                                                                                                                   | 47     |

## Bloco 3: avisos, privacidade e sem internet (itens 10, 15, 16, 30 e 31)

| Nº  | Faça                                                                                                      | Item   |
| --- | --------------------------------------------------------------------------------------------------------- | ------ |
| 3.1 | Lembrete para daqui a 2 minutos, com a tela bloqueada. Chega no celular e vibra na Fit3?                  | 16, 30 |
| 3.2 | No widget, toque em Adiar 1 h num lembrete e em Concluir em outro. Responda a nota de 1 a 5               | 31     |
| 3.3 | Termine um foco com o app fechado. O aviso chega, e os botões fazem o que dizem?                          | 16, 31 |
| 3.4 | Ligue o Modo privado e repita o 3.1. O nome da missão não pode aparecer no celular nem na Fit3            | 10     |
| 3.5 | Modo avião: faça um check-in, anote uma ideia e rode um foco curto. Ligue a internet e veja se tudo subiu | 15     |

## Bloco 4: pulseira (itens 22, 24, 26, 29 e 32)

| Nº  | Faça                                                                                          | Item   |
| --- | --------------------------------------------------------------------------------------------- | ------ |
| 4.1 | Ajustes → Dados da pulseira: ligue Sono, Passos e Batimentos e confira se os números aparecem | 22, 32 |
| 4.2 | Depois de dormir com a Fit3, o sono aparece no app e conta no pilar Sono?                     | 24     |
| 4.3 | Faça a quest de recuperação (caminhada ou suspiro). O app mostra o que a pulseira confirmou?  | 26     |
| 4.4 | Desligue uma métrica e use o botão de apagar o sono enviado. Some mesmo?                      | 29     |

## Bloco 5: app e Guardião (itens 17 e 18)

| Nº  | Faça                                                                                          | Item |
| --- | --------------------------------------------------------------------------------------------- | ---- |
| 5.1 | Feche o app e reinicie o celular. Ele abre já no seu servidor, sem pedir o endereço?          | 17   |
| 5.2 | Use o botão voltar do Android em várias telas. Ele volta, em vez de fechar o app?             | 17   |
| 5.3 | Ajustes → Guardião neste celular: inicie um foco e abra um app bloqueado. A barreira aparece? | 18   |
| 5.4 | Abra um site bloqueado no Chrome durante o foco                                               | 18   |

## Fora deste roteiro

Os itens 36 (Guardião do computador), 39 (ambiente de teste) e 41 (aviso quando o app cair) dependem do computador e do
notebook. O 39 e o 41 ainda precisam de preparo.
