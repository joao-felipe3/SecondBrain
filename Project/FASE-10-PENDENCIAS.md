# Fase 10: o que falta

Atualizado em 28/12/2026, na branch `main`. A fase base está fechada (54/54). A extensão da Aventura
está toda no código nos [requisitos](REQUISITOS.md) (47/47 ativos), e as cinco regiões (Floresta v2, Minas, Pântano,
Ruínas e Salão Vazio) já estão integradas na `main`. O que cada requisito da Aventura faz fica em
[FASE-10-AVENTURA-REQUISITOS.md](FASE-10-AVENTURA-REQUISITOS.md) e a campanha em
[FASE-10-AVENTURA-CAMPANHA.md](FASE-10-AVENTURA-CAMPANHA.md). Os checklists das fases 8 a 12 foram
removidos por estarem concluídos; o histórico fica no git.

## 1. Código e arte

Feito em 21/12: roupas por classe e nível e o gato equipado (AV12; capa e espada curta saíram), o herói escondido no
foco pausado, a colheita em cena, os momentos de Crítico e Abertura Relâmpago, o golpe do Guardião e "Chama atual" no
Bardo.

Feito em 28/12:

- [x] **Causa do fallback silencioso no Bardo e no Mestre:** `ChroniclesService` e `MentorService` faziam `JSON.parse`
      direto dentro de `catch {}` silencioso, o que quebrava sempre que o modelo padrão (`gemma-4-31b-it`, sem JSON mode)
      respondia com bloco Markdown ` ```json `. Ambos foram migrados para `generateValidated` (extração tolerante +
      validação Zod + 1 nova tentativa) e agora registram aviso em log (`Logger.warn`) ao cair na reserva local.
- [x] **Nara antes do risco (AV28) e indícios nos chefes (AV26):** a Floresta ganhou o acampamento de Nara (foco 4) e um
      encontro direto com falas dela no barranco (foco 6) antes da escolha da voz (foco 9); Grolm (foco 11) e Morga
      (focos 24 e 27) receberam indícios em cena e vislumbres de lamparina antes das escolhas grandes.
- [ ] Opcional (arte): expressões extras do Bardo e do Mestre (piscar os olhos, virar folha de livro). As marionetes já
      rodam ciclos ósseos (`gesto_tocar`/`gesto_olhar` + boca do canto no Bardo; `gesto_ler`/`gesto_virar` no Mestre),
      mas não possuem camadas de sprite de olhos fechados ou folha virando — exigiria gerar novas camadas no pipeline de
      marionetes.

## 2. QA da Aventura (teste completo, por você, sem spoilers)

Tudo o que está "no código, falta QA" nos requisitos. Itens que nunca foram vistos no app rodando: a vigília e as falas
de retomada, os Ecos por nível, o coro e a lareira, o aviso de decisão importante, os selos do Salão no Mapa de Destinos.
Ao testar, validar em jogo se os novos indícios antes das escolhas de Grolm e Morga (AV26) e as cenas da Nara nos focos
4 e 6 (AV28) estão no tom certo. Os textos escritos por mim (lugares, Crônica, aviso, falas de constância, volta da Nara)
são rascunho para revisar.

## 3. Configuração e testes reais

Os itens com IA gastam crédito do Gemini e só rodam com o seu ok.

- [x] Conferir/gerar chaves VAPID no `Backend/.env` (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `VAPID_SUBJECT`
      copiados do `.env` do notebook em 28/12/2026 e carregados no Backend local).
- [x] Pôr `GITHUB_WEBHOOK_SECRET` no `Backend/.env` e validar assinatura HMAC localmente (`POST /webhooks/github`:
      `401` sem assinatura válida; `201` em `ping` e `push` assinados em 28/12/2026).
- [ ] Notificação push chegando com o app fechado (depende das chaves VAPID e teste no aparelho).
- [ ] Webhook recebendo um `push` real vindo do GitHub (cadastrar o mesmo `GITHUB_WEBHOOK_SECRET` na URL pública do
      servidor nas configurações do repositório no GitHub).
- [x] **Texto do Bardo pelo Gemini.** Validado em 28/12/2026 com `gemma-4-31b-it` real (`generationSource: 'ai'`,
      4 versos de letra, `BARD_SONG_ENABLED=false` sem acionar Lyria pago, usuário isolado).
- [x] **Geração de inimigo com o Gemini real.** Validada em 28/12/2026 via `RpgQueueService` com `gemma-4-31b-it`
      (`generationSource: 'ai'`, entidade `golem` válida, usuário isolado).
- [x] **Conversa com o Mestre no formato novo:** validada em 28/12/2026 com `gemma-4-31b-it` (relatório da semana,
      3+3 respostas prontas, conselho `source: 'ai'` e "Seguir o conselho" aplicando pesos uma única vez, usuário
      isolado). _(No `default-user`, a próxima conversa da semana já entra no formato novo.)_
- [x] **Reserva local do Mestre com `MENTOR_AI_ENABLED=false`:** validada em 28/12/2026 (`geminiCalls: 0`,
      `source: 'local'`, usuário isolado).
- [ ] Medir a fluidez no notebook (Intel HD 520): as folhas de animação chegam a 16 mil px de largura, e o Salão de
      Crônicas junta Bardo, Mestre, tochas e áudio.

## 4. Licenças e repositório

- [x] **Paleta ENDESGA 32 revisada (28/12/2026).** Valores hex/RGB de paleta não possuem restrição autoral (uso livre,
      inclusive comercial); crédito ao autor (**ENDESGA**, <https://lospec.com/palette-list/endesga-32>) registrado em
      [LICENSES.md](../scripts/action-sprites/LICENSES.md) para incluir nos créditos ao publicar.
- [x] Registrar em [LICENSES.md](../scripts/action-sprites/LICENSES.md) o que vier do PixelLab, como a prova pede.
- [x] Revisão dos alertas e PRs do Dependabot (28/12/2026): `0` alertas de segurança no GitHub e `0` vulnerabilidades no
      `npm audit` (raiz, Backend e Frontend); PRs `#107` (`windows-sys 0.101.0`) e `#113` (`ioredis 6.2.0`) mergeados;
      PRs `#110`, `#111` e `#112` fechados por exigirem Node 22+ (CI ainda em Node `20.x`).
- [ ] Acompanhar o `@dependabot rebase` na PR `#129` (`npm-small`, 22 updates; estava falhando por `Frontend/package-lock.json`
      sem `rollup-plugin-visualizer@6.0.11`) e mergear assim que o CI ficar verde.

## 5. Decisões já tomadas

- **Animar com os efeitos do Windows desligados:** sim; o "Modo minimalista" desliga (13/12).
- **Modo Gentil e alerta de prazo:** continua calando (14/12). Sem inimigos para tarefas antigas (14/12).
- **Dragão:** fase futura; o chefe da Fase 10 é o Cavaleiro Vazio (13/12).
- **Cena com o Mestre:** números da semana, respostas prontas e conselho da IA com reserva local; o ajuste só muda os
  pesos quando a pessoa clica em "Seguir o conselho" (18/12).
- **PixelLab:** entra para cenário, monstros e selos (prova em [adr/020-phase-10-pixel-art-direction.md](adr/020-phase-10-pixel-art-direction.md)).
- **Ordem e familiares (20/12):** Salão Vazio antes de tudo; familiares pela história; pausa com bonecos animados.
- **Mural de contratos (AV44 a AV55): descartado (20/12).** A gamificação é secundária e não disputa com o propósito do
  aplicativo; o mural de tarefas já concentra os contratos.
- **Volta da Nara:** visita ao acampamento depois do fim do Salão (`nara-fica`, menos no Final C).
- **Perda sem culpa (AV39):** pular a pausa nunca perde a Nara; decisões importantes avisam e pedem confirmação.
