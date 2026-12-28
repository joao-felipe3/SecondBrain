# ADR-034: Aprender o que ajuda quando você trava

- **Status**: ✅ Aceito (24/12/2026); implementado, falta uso real
- **Domínio**: Backend e Frontend

## Contexto

A ajuda para começar ([ADR-029](029-start-help-on-stuck-tasks.md)) oferece três jeitos, sempre na mesma ordem, e pergunta "Ajudou a
começar?". A Fase 16 pede que o app aprenda com essa resposta (itens 15, 19 e 20). Uma pessoa dá uma ou duas respostas por semana,
então o método precisa funcionar com dezenas delas e não pode afirmar o que elas não mostram.

## Decisão

- **Método**: Thompson sampling. Para cada jeito o app guarda quantas vezes ajudou e quantas não, sorteia uma chance dentro do que
  já se sabe e destaca a maior. O que ajuda mais ganha quase sempre, e o pouco conhecido ainda tem a sua vez.
- **Três situações, no máximo**: Energia abaixo de 40, tarefa vaga e o resto. As respostas de outras situações valem, juntas, até 4.
- **O recente pesa mais**: uma resposta de 60 dias vale metade, e depois de 180 dias ela não conta.
- **O destaque não fica mudando**: o sorteio sai da tarefa e do número de adiamentos. Ele só muda quando a tarefa é adiada de novo,
  quando um jeito não ajuda ou quando chegam respostas novas.
- **Só destaca**: os três jeitos continuam ali. O destacado vem primeiro; o que não ajudou desta vez vai para o fim.
- **Só afirma com base**: "O que mais ajudou você até agora" exige 8 respostas, 4 delas no jeito, e uma vantagem maior que a
  incerteza. Antes disso o convite é "Que tal este hoje?".
- **Precisa valer a pena**: a partir de 20 respostas, se destacar não ajudaria pelo menos 10 pontos a mais do que começar sempre pelo
  primeiro da lista, a ordem fixa volta. A conta é refeita a cada leitura, então o destaque pode voltar.
- **Controle da pessoa**: o placar aparece em cada jeito e na aba "Padrões", com "Zerar placar". O destaque é desligado no painel
  "Por que o app sugeriu isso?".

Cada escolha guarda a situação, o jeito destacado e a versão da regra. O passo que a pessoa escreve continua sem sair da tela.

## Por que estes números

Uma simulação com 300 pessoas inventadas e 30 a 60 respostas cada mostrou que, sem exigir vantagem clara, o app afirmava errado em cerca
de um terço das vezes quando os jeitos ajudavam quase igual (70% contra 50%). Com a exigência, isso caiu para cerca de 10%, e para 1 a
3% quando a diferença é grande (80% contra 40%). O preço é afirmar menos.

## Onde no código

- `Backend/src/mirror/rules/start-learning.util.ts`: o método e os números. `start-help.service.ts`: a leitura e o placar.
- `GET` e `DELETE /mirror/start-help/score`. Zerar marca as respostas como esquecidas; "O que tem ajudado" continua contando.
- `Frontend/features/mirror/components/StartHelpTab.vue` e `StartScoreSection.vue`.

## Consequências

- No começo o destaque é quase um sorteio. A diferença só deve aparecer depois de algumas semanas.
- A recompensa começa só com a resposta "Ajudou"; sinais comportamentais extras ("concluiu no dia", "adiou de novo" e "dispensou/ignorou") passaram a ser configuráveis por feature flags e pesos em 28/12/2026 ([ADR-048](048-configurable-learning-reward-flags.md), item 16).
- Uma segunda pergunta só entra depois de avaliar esta com uso real.
