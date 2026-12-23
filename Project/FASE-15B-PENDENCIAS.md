# Fase 15B: o que espera uma decisão

Escrito na madrugada de 23/12/2026, junto das Fatias 2 a 5. Aqui está o que **não foi implementado** porque depende de uma
escolha de produto ou de tela. As recomendações não foram aplicadas. O que já está pronto fica no
[checklist](FASE-15B-CHECKLIST.md), e os números entre parênteses são os itens da Fase 15 em [REQUISITOS.md](REQUISITOS.md).

## Decisões

### 1. Tarefa vaga: avisar ou bloquear? (16)

- **Ficou de fora:** qualquer reação ao criar uma tarefa vaga quando "Não estava claro o que fazer" se repete.
- **Opções:** (a) um aviso na criação, com um atalho para escrever quando a tarefa está pronta; (b) não deixar criar sem
  isso; (c) nada na criação, só o padrão na gaveta.
- **Recomendação:** (a). Bloquear atrapalha justamente quem quer anotar rápido.
- **Já pronto:** o app reconhece uma tarefa vaga (sem critério, sem definição de pronto, sem passos e com descrição curta) e
  sabe quando esse motivo virou padrão.
- **Falta:** pouco. O aviso no formulário e o teste.

### 2. Ansiedade ou vontade de evitar: onde a ajuda começa? (18)

- **Ficou de fora:** a intervenção guiada, isto é, abrir o passo minúsculo, a olhada de 2 minutos ou o WOOP na hora.
- **Opções:** (a) na ficha da tarefa, quando ela já foi adiada; (b) na conversa do "Encerrar o dia", preparando para o dia
  seguinte; (c) num aviso, com o monitoramento ligado.
- **Recomendação:** (a). É onde a pessoa está quando trava, e não cria mais um aviso.
- **Já pronto:** as três formas são oferecidas na conversa, e "O que tem ajudado" conta as que a pessoa diz que funcionaram.
- **Falta:** médio. O começo guiado e a pergunta "funcionou?" depois dele.

### 3. A semana leve é uma sugestão ou muda o plano? (22)

- **Ficou de fora:** semanas pesadas, médias e leves, e os dias de recuperação.
- **Opções:** (a) sugestão que se aceita com um toque; (b) o app ajusta sozinho e avisa; (c) só o texto do painel.
- **Recomendação:** (a).
- **Já pronto:** a carga de cada semana, a comparação com o costume e o conselho em texto.
- **Falta:** grande. Depende também da decisão 4.

### 4. O que é um "atributo cognitivo", e de onde ele sai? (22, 23, 28)

- **Ficou de fora:** tudo o que separa o trabalho por tipo: foco em um ou dois atributos e o plano de 4 a 8 semanas.
- **Opções para a lista:** (a) os quatro do requisito (escrita, estudo, execução e manutenção); (b) uma lista feita pela
  pessoa.
- **Opções para a origem:** (a) uma etiqueta ligada a cada atributo; (b) um campo novo na tarefa; (c) a IA classifica.
- **Recomendação:** os quatro, ligados a etiquetas uma vez só. Não pede nada a cada tarefa e não gasta crédito de IA.
- **Já pronto:** as etiquetas de cada momento ficam guardadas em `task_history`.
- **Falta:** grande. É a base das decisões 3 e 7.

### 5. Quando a semana não sai como esperado, o que o app pode mudar? (24)

- **Ficou de fora:** o ajuste do plano.
- **Opções:** (a) propor adiar ou diminuir tarefas, uma por uma, com o motivo; (b) só diminuir o orçamento do dia; (c)
  mudar sozinho e permitir desfazer.
- **Recomendação:** (a), com "ignorar" sempre à vista.
- **Já pronto:** carga, Energia do dia, adiamentos e esforço respondido.
- **Falta:** médio a grande.

### 6. O que perguntar no diagnóstico inicial, e quando? (27)

- **Ficou de fora:** qualquer pergunta. A gaveta mostra só o que o app já observou e o que falta para saber o resto.
- **Opções:** (a) um botão "Completar" ali mesmo, com 3 perguntas (objetivo, restrições, manhã ou noite); (b) na primeira
  abertura do app; (c) não perguntar nada.
- **Recomendação:** (a).
- **Falta:** pouco a médio.

### 7. Como é o plano de 4 a 8 semanas? (28)

- **Ficou de fora:** o plano inteiro.
- **Pergunta:** quem escolhe a habilidade principal e a de apoio, a pessoa ou o app? E onde o plano mora?
- **Recomendação:** a pessoa escolhe, com o app sugerindo. Um plano por vez, na mesma gaveta.
- **Falta:** grande. Depende da decisão 4.

## Escolhas de tela a confirmar

Foram feitas para as fatias poderem ser usadas, e são fáceis de mudar.

- "Padrões" e "Carga" são duas abas novas na gaveta "Diário, Flow & Viés" do Gabinete do Dia.
- As técnicas e "O que o app já sabe de você" ficam no fim da aba "Padrões".
- Na ficha da tarefa, as técnicas que combinam aparecem na aba WOOP, no máximo duas. Sem técnica que combine, nada aparece.
- "Deixar pra lá" esconde um padrão por 30 dias.

## Números provisórios

Cada grupo está num lugar só do código. Precisam de uso real para acertar.

| O que                                                 | Valor                               | Onde              |
| ----------------------------------------------------- | ----------------------------------- | ----------------- |
| Vezes para virar padrão, e período                    | 4 em 30 dias                        | `PATTERN_TUNING`  |
| Quanto mais frequente do que nas outras situações     | 1,5 vez, com 4 casos para comparar  | `PATTERN_TUNING`  |
| Energia baixa                                         | menos de 40 de 100                  | `PATTERN_TUNING`  |
| Padrões mostrados de uma vez                          | 6                                   | `PATTERN_TUNING`  |
| Histórico mínimo para mostrar a carga                 | 28 dias, 10 deles com trabalho      | `LOAD_TUNING`     |
| Últimos dias sobre o costume: leve, acima e bem acima | 0,7 · 1,3 · 1,5                     | `LOAD_TUNING`     |
| Esforço quando não há resposta nem previsão           | 5 de 10                             | `LOAD_TUNING`     |
| Diferença mínima de tempo para propor a conversa      | 15 min, além do dobro ou da metade  | `DEBRIEF_TUNING`  |
| Foco necessário para dizer a melhor parte do dia      | 5 h, com 40% ou mais no mesmo bloco | `PORTRAIT_TUNING` |
| Adiamentos para sugerir uma técnica sem etiqueta      | 2                                   | `STUCK_POSTPONES` |

## Limites conhecidos

- A regra criada a partir de um padrão vale para todas as tarefas. Um padrão "à noite" ou "em cálculo" ainda não cria uma
  regra só para a noite ou só para cálculo, porque os gatilhos da Fase 11 não têm esse filtro.
- Os avisos das regras só aparecem com o monitoramento ligado. A tela diz isso.
- Os momentos de conclusão e adiamento só têm hora, etiquetas e clareza a partir da Fatia 2. Os padrões começam vazios.
- No celular, o selo de cera da ficha da tarefa cobre o botão da aba WOOP. Já era assim antes da 15B.
