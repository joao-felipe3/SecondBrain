# Fase 10: o que falta

Atualizado em 20/12/2026, na branch `feat/adventure-regions`. A fase base está fechada (54/54). A extensão da Aventura
está em 46/47 nos [requisitos](REQUISITOS.md), e as cinco regiões (Floresta, Minas, Pântano, Ruínas e Salão Vazio)
estão no código. O que cada requisito da Aventura faz fica em [FASE-10-AVENTURA-REQUISITOS.md](FASE-10-AVENTURA-REQUISITOS.md)
e a campanha em [FASE-10-AVENTURA-CAMPANHA.md](FASE-10-AVENTURA-CAMPANHA.md). Os checklists das fases 8 a 12 foram
removidos por estarem concluídos; o histórico fica no git.

## 1. Código e arte

- [ ] **AV12, equipamento do herói:** roupas por tier, capa e espada curta em pixel art. Adiado de propósito.
- [ ] Cena do foco pausado (`hide`) e da colheita (`gather`).
- [ ] O `flee` dos monstros está desenhado, mas nada o usa.
- [ ] O gato (`familiar`): conferir se aparece fora do retrato.
- [ ] A capa rígida do desenho pintado: rever quando ela for para pixel art.
- [ ] Trocar "Streak atual" por "Chama atual" no texto local do Bardo.
- [ ] Opcional: expressões do Bardo e do Mestre (piscar, virar a página).

## 2. QA da Aventura (teste completo, por você, sem spoilers)

Tudo o que está "no código, falta QA" nos requisitos. Itens que nunca foram vistos no app rodando: a vigília e as falas
de retomada, os Ecos por nível, o coro e a lareira, o aviso de decisão importante, os selos do Salão no Mapa de Destinos.
Ao testar, reparar também se as cenas dos chefes do Grolm e de Morga dão indício antes da escolha (AV26) e se Nara
precisaria de uma cena a mais antes da voz (AV28). Os textos escritos por mim (lugares, Crônica, aviso, falas de
constância, volta da Nara) são rascunho para revisar.

## 3. Configuração e testes reais

Os itens com IA gastam crédito do Gemini e só rodam com o seu ok.

- [ ] Pôr `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` e `GITHUB_WEBHOOK_SECRET` no `Backend/.env`.
- [ ] Notificação push chegando com o app fechado (depende das chaves VAPID).
- [ ] Webhook recebendo um `push` real do GitHub (depende do `GITHUB_WEBHOOK_SECRET`).
- [ ] **Texto do Bardo pelo Gemini.** A crônica real de 17/12 saiu pela reserva local. Descobrir por que o texto não veio da
      IA antes de gastar outra geração.
- [ ] Geração de inimigo com o Gemini real.
- [ ] **Conversa com o Mestre no formato novo:** relatório, respostas prontas, conselho da IA e "Seguir o conselho". A
      conversa da semana do `default-user` foi gravada no formato antigo.
- [ ] Ver a fala de reserva do Mestre com `MENTOR_AI_ENABLED=false`.
- [ ] Medir a fluidez no notebook (Intel HD 520): as folhas de animação chegam a 16 mil px de largura, e o Salão de
      Crônicas junta Bardo, Mestre, tochas e áudio.

## 4. Licenças e repositório

- [ ] **Paleta ENDESGA 32 sem licença declarada.** A origem é <https://lospec.com/palette-list/endesga-32>, e nem a página
      nem os termos do Lospec dão licença. Confirmar com o autor antes de publicar.
- [ ] Registrar em [LICENSES.md](../scripts/action-sprites/LICENSES.md) o que vier do PixelLab, como a prova pede.
- [ ] PR #39 do Dependabot (`actions/checkout` 4 → 7) e PR #37 (Gitleaks, com conflito): decidir se entram ou fecham.
- [ ] O GitHub avisa de dependências com alertas de segurança. Rever a lista do Dependabot.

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
