# ADR-049: Sono e passos pelo Health Connect

- **Status:** Proposto
- **Data:** 2026-12-28

## Contexto

A Fit3 grava no Samsung Health, que repassa ao Health Connect sono, passos e batimentos, mas não HRV nem estresse. A Fase 17
pedia HRV para o modo do dia e para o estresse (itens 23, 25, 27 e 28).

## Decisão

- Começar só por **sono e passos** (28/12/2026). O sono medido entra na Durabilidade com `source: 'health'` e chega marcado no
  check-in; a resposta da pessoa vence. Dormir 7 h ou mais é "bem", 6 h ou mais "mais ou menos", menos que isso "mal".
- **Ao servidor vão só a duração do sono e a hora de acordar.** Os passos só aparecem no celular.
- **Ligado pela pessoa**, nas configurações do app, e lido só com o app aberto.
- Health Connect do próprio Android (14 ou mais novo), sem biblioteca nova.
- Os itens que dependem de HRV ou estresse ficam adiados. Estimar pelo batimento seria um palpite capaz de encurtar o dia sem
  motivo.

## Privacidade (item 29, 29/12/2026)

- **Escolha por medida:** sono e passos se desligam separadamente, em cada celular. A medida desligada é descartada no
  aparelho: não aparece nem é enviada. A permissão do Android continua valendo à parte.
- **O mínimo guardado:** o servidor não guarda a duração nem a hora de acordar, só a nota de sono do dia (origem `health`).
- **Apagar:** `DELETE /durability/measured-sleep` remove essas notas, em qualquer aparelho. As respostas dadas pela pessoa
  ficam. Com o sono ligado, o de hoje volta a ser enviado, e a tela avisa.

## Batimentos (item 32, 29/12/2026)

- **O que o Samsung Health compartilha**, pelas telas de permissão do aparelho: passos, batimentos e sono, entre outros.
  **HRV e estresse não aparecem.**
- O app lê os batimentos, um por minuto, e mostra nas configurações quantas leituras chegaram hoje e de quanto em quanto
  tempo. **Eles não vão ao servidor.**
- Falta medir no aparelho com que atraso e frequência as leituras da Fit3 chegam. A confirmação das Quests de Recuperação
  (item 26) depende disso, porque um intervalo longo não deixa ver a queda num suspiro de 2 min.
