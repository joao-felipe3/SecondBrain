# Fase 15B: o que espera uma decisão

Escrito na madrugada de 23/12/2026, junto das Fatias 2 a 5. Aqui está o que **não foi implementado** porque depende de uma
escolha de produto ou de tela. As recomendações não foram aplicadas. O que já está pronto fica no
[checklist](FASE-15B-CHECKLIST.md), e os números entre parênteses são os itens da Fase 15 em [REQUISITOS.md](REQUISITOS.md).

## Decisões

### 1. Tarefa vaga: avisar ou bloquear? (16) — decidida em 23/12/2026

Só avisar. O aviso aparece ao criar uma tarefa pelo formulário, quando "Não estava claro o que fazer" virou padrão, e leva ao
critério de sucesso. Nunca impede de salvar. A Caixa de Descarga fica sem aviso, para continuar rápida.

### 2. Ansiedade ou vontade de evitar: onde a ajuda começa? (18) — decidida em 23/12/2026

Num botão na folha do mural, quando a tarefa já foi adiada duas vezes; ele abre a aba "Começar", com três jeitos e a pergunta
"Ajudou?" ([ADR-029](adr/029-start-help-on-stuck-tasks.md)). Dá para dispensar, e nada é bloqueado.

### 3. A semana leve é uma sugestão ou muda o plano? (22) — decidida em 23/12/2026

Sugestão que se aceita com um toque, na aba "Carga" ([ADR-028](adr/028-light-week-suggestion.md)). Aceita, cabe 30% menos
trabalho no Plano do dia por 7 dias, sem mexer em tarefa nenhuma.

- **Ainda em aberto:** semanas pesadas e médias planejadas, e os dias de recuperação.

### 4. O que é um "atributo cognitivo", e de onde ele sai? (22, 23, 28) — decidida em 23/12/2026

Os quatro do requisito, com o nome "tipo de trabalho", herdados do projeto e com troca opcional na tarefa
([ADR-026](adr/026-work-types-from-projects.md)). A escolha e a soma por tipo estão prontas. As decisões 3 e 7 já podem ser
tomadas.

### 5. Quando a semana não sai como esperado, o que o app pode mudar? (24) — decidida em 23/12/2026

Nada sozinho. Quando a semana não cabe, ele propõe até três ajustes: baixar a meta do plano só naquela semana ou passar uma
tarefa para outro dia, com o motivo, "Aceitar" e "Ignorar" ([ADR-032](adr/032-week-adjustments.md)). Aceitar não conta como
adiamento.

### 6. O que perguntar no diagnóstico inicial, e quando? (27) — decidida em 23/12/2026

Três perguntas opcionais, por um botão "Completar" no fim da aba "Padrões": objetivo, o que atrapalha a rotina e quando a
pessoa acha que rende mais ([ADR-030](adr/030-self-reported-baseline.md)). As respostas não vão para a IA e ainda não mudam nada
no plano.

### 7. Como é o plano de 4 a 8 semanas? (23, 28) — decidida em 23/12/2026

Um plano por vez, criado só pela pessoa: um projeto principal com meta de horas por semana, um de apoio e um hábito opcionais
([ADR-031](adr/031-cycle-plan.md)). As tarefas dele sobem um pouco no Plano do dia, abaixo de qualquer prazo, e dá para desligar.
O plano fica na aba "Plano" da gaveta, com uma linha no Gabinete do Dia e um bloco na revisão semanal.

## Escolhas de tela a confirmar

Foram feitas para as fatias poderem ser usadas, e são fáceis de mudar.

- "Padrões" e "Carga" são duas abas novas na gaveta "Diário, Flow & Viés" do Gabinete do Dia.
- As técnicas e "O que o app já sabe de você" ficam no fim da aba "Padrões".
- Na ficha da tarefa, as técnicas que combinam aparecem na aba WOOP, no máximo duas. Sem técnica que combine, nada aparece.
- "Deixar pra lá" esconde um padrão por 30 dias. O de falta de clareza, escondido, também desliga o aviso de tarefa vaga.
- O tipo de trabalho fica ao lado do projeto no formulário da tarefa e nos dados do projeto, na primeira página do livro.
- O tempo por tipo aparece na aba "Carga", dos últimos 7 dias, mesmo antes de haver histórico para comparar.

## Números provisórios

Cada grupo está num lugar só do código. Precisam de uso real para acertar.

| O que                                                  | Valor                               | Onde                |
| ------------------------------------------------------ | ----------------------------------- | ------------------- |
| Vezes para virar padrão, e período                     | 4 em 30 dias                        | `PATTERN_TUNING`    |
| Quanto mais frequente do que nas outras situações      | 1,5 vez, com 4 casos para comparar  | `PATTERN_TUNING`    |
| Energia baixa                                          | menos de 40 de 100                  | `PATTERN_TUNING`    |
| Padrões mostrados de uma vez                           | 6                                   | `PATTERN_TUNING`    |
| Histórico mínimo para mostrar a carga                  | 28 dias, 10 deles com trabalho      | `LOAD_TUNING`       |
| Últimos dias sobre o costume: leve, acima e bem acima  | 0,7 · 1,3 · 1,5                     | `LOAD_TUNING`       |
| Esforço quando não há resposta nem previsão            | 5 de 10                             | `LOAD_TUNING`       |
| Semana leve: duração e quanto cabe no plano            | 7 dias, 70%                         | `LIGHT_WEEK_TUNING` |
| Semanas pesadas seguidas para sugerir a leve           | 3, cada uma 1,3 vez o costume       | `LIGHT_WEEK_TUNING` |
| Plano: limites da meta e dias por trás da sugestão     | 30 min a 40 h por semana, 28 dias   | `CYCLE_TUNING`      |
| Plano: quanto a tarefa sobe no Plano do dia            | 9 no principal, 5 no apoio          | `DAY_PLAN_WEIGHTS`  |
| Ajuste da semana: dias olhados e falta mínima de tempo | 7 dias, 30 min                      | `WEEK_FIT_TUNING`   |
| Ajuste da semana: propostas de uma vez                 | 3                                   | `WEEK_FIT_TUNING`   |
| Diferença mínima de tempo para propor a conversa       | 15 min, além do dobro ou da metade  | `DEBRIEF_TUNING`    |
| Foco necessário para dizer a melhor parte do dia       | 5 h, com 40% ou mais no mesmo bloco | `PORTRAIT_TUNING`   |
| Adiamentos para sugerir uma técnica sem etiqueta       | 2                                   | `STUCK_POSTPONES`   |
| Adiamentos para oferecer ajuda para começar            | 2                                   | `STUCK_POSTPONES`   |

## Limites conhecidos

- A regra criada a partir de um padrão vale para todas as tarefas. Um padrão "à noite" ou "em cálculo" ainda não cria uma
  regra só para a noite ou só para cálculo, porque os gatilhos da Fase 11 não têm esse filtro.
- Os avisos das regras só aparecem com o monitoramento ligado. A tela diz isso.
- Os momentos de conclusão e adiamento só têm hora, etiquetas e clareza a partir da Fatia 2. Os padrões começam vazios.
- No celular, o selo de cera da ficha da tarefa cobre o botão da aba WOOP. Já era assim antes da 15B.
