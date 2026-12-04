# Fase 6 — pendências que precisam de decisão

> O que ainda não foi implementado porque depende de uma escolha do usuário, e os valores provisórios para revisar.
> Em cada pendência: o que falta, a pergunta, as opções, a recomendação e o que já está pronto.
> Gerado durante a execução noturna de 04/12/2026 (`Project/OVERNIGHT_FASE6.md`).

## Resumo

| #    | Onda · item | Pendência (curta)                     | Bloqueia o quê                      | Esforço para terminar |
| ---- | ----------- | ------------------------------------- | ----------------------------------- | :-------------------: |
| P-01 | B · 7       | Onde fica a entrada da loja no saguão | Comprar recompensas pela tela       |           P           |
| P-02 | A · 2       | Check-in também fora do saguão?       | Check-in no mural e na tela de foco |           P           |

## Pendências (não implementado)

### P-01 · Onda B · item 7 — onde fica a loja no saguão

- **O que ficou de fora:** o ponto de entrada da loja no saguão. A loja existe (Backend, composable e componente),
  mas nenhum hotspot ou botão novo do saguão a abre.
- **Pergunta:** em que ponto do saguão a loja abre?
- **Opções:**
  - **Balcão (hotspot do balcão):** junta ficha e loja no mesmo lugar; o balcão fica mais cheio.
  - **Caneca (hotspot da caneca):** um lugar próprio, "a taverna"; mais um hotspot para descobrir.
  - **Botão dentro da Ficha do Aventureiro:** sem hotspot novo; a loja vira uma aba da ficha.
- **Recomendação:** (preenchida ao implementar a Onda B).
- **O que já está pronto:** (preenchido ao implementar a Onda B).
- **Para terminar:** ligar o componente ao ponto escolhido. Estimativa P.

### P-02 · Onda A · item 2 — check-in fora do saguão

- **O que ficou de fora:** o check-in no mural de tarefas e na tela de foco. Ele existe no saguão e no painel do
  pomodoro, como o plano manda.
- **Pergunta:** o check-in também aparece no mural e na tela de foco?
- **Opções:**
  - **Só saguão e pomodoro (como está):** menos interrupção; quem não passa no saguão marca menos.
  - **Também na tela de foco, ao terminar um foco:** pergunta no momento natural; pode cansar.
  - **Também no mural:** sempre à mão; mais um controle numa tela já cheia.
- **Recomendação:** (preenchida ao implementar a Onda A).
- **O que já está pronto:** (preenchido ao implementar a Onda A).
- **Para terminar:** reaproveitar o componente do check-in no lugar escolhido. Estimativa P.

## Valores provisórios (implementados, revise os números)

| Valor | Usado | Onde (arquivo:linha) | Efeito de aumentar ou diminuir |
| ----- | ----- | -------------------- | ------------------------------ |

## Ambiguidades resolvidas por padrão técnico (categoria A relevante)
