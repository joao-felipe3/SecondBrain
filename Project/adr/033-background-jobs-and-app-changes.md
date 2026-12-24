# ADR-033: Base da IA autônoma: fila no MongoDB, registro do que o app mudou e conferência da IA

- **Status**: ✅ Aceito (24/12/2026); implementado, falta uso real
- **Domínio**: Backend e Frontend

## Contexto

A Fase 16 vai planejar o dia seguinte e indexar anotações sem a pessoa olhando. Isso pede três garantias que o app não tinha num
lugar só: um trabalho que falha tenta de novo sem repetir o efeito, o que o app muda aparece e pode ser desfeito, e nenhuma
resposta da IA vira dado sem conferência.

O texto original pedia BullMQ com Redis ou RabbitMQ. O servidor planejado tem 512 MB e uma pessoa usando.

## Decisão

### Fila (itens 3 e 6)

- A fila fica **no próprio MongoDB** (`background_jobs`), sem serviço novo. `kind` e `key` são únicos: pedir duas vezes não
  duplica.
- Cada tentativa tem prazo de 5 minutos. Se o processo cair, outra pega; a que terminar atrasada não grava mais nada.
- Uma falha espera 1, 4 e 16 minutos. Na quarta, o trabalho fica como `dead`, com o erro guardado. Pedir de novo recomeça.
- O trabalho **pode rodar mais de uma vez**, então quem o faz precisa dar o mesmo resultado ao repetir.
- Primeiro uso: um ouvinte de evento marcado com `retry: true` é tentado de novo sozinho. Antes, um XP que falhou esperava alguém
  rodar `npm run events:replay` ([ADR-011](011-domain-events-bus.md)). Só entram ouvintes seguros de repetir e que ainda fazem
  sentido horas depois.

### Registro do que o app mudou (itens 7 e 27)

- `app_changes` guarda, por 90 dias, uma frase, o motivo, a versão da regra, os números que ela usou e o antes e depois.
- Quem muda registra e ensina a desfazer (`AppChangesService.register`). **Desfazer nunca passa por cima** do que a pessoa mudou
  depois.
- A lista fica no painel "Por que o app sugeriu isso?". Hoje entram os ajustes da semana ([ADR-032](032-week-adjustments.md)) e o
  que as regras automáticas registram ([ADR-024](024-progress-suggestions-and-city-places.md)).

### Conferência da IA (itens 4, 22 e 24)

- Toda resposta passa por `generateValidated` ou, onde há um leitor próprio mais tolerante, por `checkAiValue`, `requireAiValue`
  ou `keepValidItems`. As micro-tarefas e a jornada têm esquema próprio e passam pelo saneamento.
- Um item torto sai da lista sozinho. Um campo opcional ilegível vira ausente, e não derruba a resposta inteira.
- `src/ai` não importa nenhum módulo do domínio: a IA devolve texto conferido, e quem grava é o domínio. O
  `dependency-cruiser` barra o contrário, e um teste barra chamada à IA sem conferência.

## Onde no código

- `Backend/src/shared/jobs/` e `Backend/src/shared/app-changes/` (`GET /app-changes`, `POST /app-changes/:id/undo`).
- `Backend/src/ai/guardrails/validated-generation.ts`.
- `Frontend/features/settings/components/AppChangesList.vue`.

## Consequências

- A fila é conferida a cada 30 segundos, um trabalho por vez. Serve para o que pode esperar, não para o que a tela aguarda.
- A geração do jogo e o agente de projeto continuam com as filas próprias, que já funcionam.
- Repetir uma geração com a mesma entrada (parte do item 27) fica para o plano da noite, que é quem vai gerar.
- A consulta do guia do código (`/ai/wiki-query`) devolve o texto como veio: é de quem desenvolve, e nenhuma tela usa.
