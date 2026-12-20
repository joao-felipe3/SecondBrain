# Fase 10: o que falta

Atualizado em 18/12/2026, depois do merge dos PRs #66 (Salão de Crônicas: Bardo cantando e Cena com o Mestre) e #67
(colheita de ervas na Aventura). Tudo o que estava pronto já está na `main`. O histórico fica no git e no
[checklist](FASE-10-CHECKLIST.md).

A fase agora segue em duas frentes:

1. **Arte, animação e Aventura Fatia 2:** trabalho seu, a partir da
   [prova do PixelLab](FASE-10-PROVA-PIXELLAB.md). A seção 1 só lista o que essa frente precisa cobrir.
2. **O resto:** o checklist da seção 2, para fazer depois.

## 1. Frente do PixelLab (arte, animação e Aventura Fatia 2)

Ficam aqui só para não se perderem. A ordem e o modo de fazer estão na [prova](FASE-10-PROVA-PIXELLAB.md) e no
[plano da Aventura](FASE-10-AVENTURA-PLANO.md).

- Roupas por tier, capa e espada curta em pixel art (item 51 do [REQUISITOS](REQUISITOS.md), que é o mesmo que o AV12).
- O foco pausado (`hide`) ainda não tem cena.
- O `flee` dos monstros está desenhado, mas nada o usa.
- O gato (`familiar`): conferir se aparece fora do retrato.
- A capa rígida do desenho pintado: rever quando ela for para pixel art.
- Fatia 2 da [Aventura](FASE-10-AVENTURA-REQUISITOS.md):
  - AV10: mobs e regiões liberados pelo nível;
  - AV11: mapa da campanha;
  - AV13: decisões implícitas;
  - AV14: uma escolha numa região muda outra;
  - AV22: cada região traz um companheiro de volta ao Saguão.
- Decisões que ainda faltam na Aventura:
  - a ferida e o dilema de cada companheiro;
  - se a quest fica ligada a uma tarefa ou é sorteada entre as do dia;
  - quem faz os cenários das próximas regiões.

  A prova do PixelLab responde a terceira.

## 2. Checklist para depois

### Configuração

- [ ] Pôr `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` e `GITHUB_WEBHOOK_SECRET` no `Backend/.env`.

### Testar de verdade

Os itens com IA gastam crédito do Gemini e só rodam com o seu ok.

- [ ] Notificação push chegando com o app fechado (depende das chaves VAPID).
- [ ] Webhook recebendo um `push` real do GitHub (depende do `GITHUB_WEBHOOK_SECRET`).
- [ ] **Texto do Bardo pelo Gemini.** A crônica real de 17/12 saiu pela reserva local, e só o canto do Lyria funcionou.
      Descobrir por que o texto não veio da IA antes de gastar outra geração.
- [ ] Geração de inimigo com o Gemini real.
- [ ] **Conversa com o Mestre no formato novo.** Testar o relatório, as respostas prontas, o conselho da IA e o "Seguir o
      conselho". A conversa desta semana do `default-user` foi gravada no formato antigo, então o fluxo novo só aparece
      na semana que vem, a menos que essa entrada seja apagada do banco.
- [ ] Ver a fala de reserva do Mestre com `MENTOR_AI_ENABLED=false`.

### Conferir com você

- [ ] Medir a fluidez no notebook (Intel HD 520). As folhas de animação chegam a 16 mil px de largura, e o Salão de
      Crônicas tem Bardo, Mestre, tochas e áudio ao mesmo tempo.

### Pequenos ajustes no Salão de Crônicas

- [ ] Trocar "Streak atual" por "Chama atual" no texto local do Bardo.
- [ ] Opcional: expressões do Bardo e do Mestre (piscar, virar a página).

### Licenças e documentos

- [ ] **Paleta ENDESGA 32 sem licença declarada.** A origem é <https://lospec.com/palette-list/endesga-32>, e nem a
      página nem os termos do Lospec dão licença. Confirmar com o autor antes de publicar.
- [ ] Registrar em [LICENSES.md](../scripts/action-sprites/LICENSES.md) o que vier do PixelLab, como a prova pede.
- [ ] Atualizar o [FASE-10-PIPELINE-ARTE.md](FASE-10-PIPELINE-ARTE.md), que ainda descreve o desenho pintado e tem cinco
      passos do pipeline 3D sem marcar. Esperar a decisão da prova do PixelLab.
- [ ] Registrar no [checklist](FASE-10-CHECKLIST.md) o Salão de Crônicas, o canto do Bardo e a Cena com o Mestre.

### Repositório (fora da fase, mas aberto)

- [ ] PR #39 do Dependabot (`actions/checkout` 4 → 7) e PR #37 (Gitleaks, com conflito): decidir se entram ou fecham.
- [ ] O GitHub avisa de dependências com alertas de segurança. Rever a lista do Dependabot.

## 3. Decisões

| #   | Pergunta                                      | Situação                                                                                        |
| --- | --------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| A1  | Animar com os efeitos do Windows desligados?  | **Decidido em 13/12:** sim. O "Modo minimalista" desliga.                                       |
| A2  | Quando cada ação aparece?                     | Substituída pela luta encenada.                                                                 |
| B1  | Como a Sanidade se recupera?                  | Resolvida no código.                                                                            |
| B2  | O Modo Gentil deve calar o alerta de prazo?   | **Decidido em 14/12:** continua calando, como hoje.                                             |
| B3  | Criar inimigos para as tarefas antigas?       | **Decidido em 14/12:** não; o app ainda não tem usuários.                                       |
| C1  | O dragão volta?                               | **Decidido em 13/12:** fica para fase futura; o chefe da Fase 10 é o Cavaleiro Vazio.           |
| D1  | O que a Cena com o Mestre entrega?            | **Decidido em 18/12:** números da semana, respostas prontas e conselho da IA com reserva local. |
| D2  | O ajuste do Mestre muda os pesos sozinho?     | **Decidido em 18/12:** não; só quando a pessoa clica em "Seguir o conselho".                    |
| E1  | PixelLab entra para cenário, monstros, ambos? | Em aberto: sai da [prova](FASE-10-PROVA-PIXELLAB.md).                                           |

## 4. Decisões de 20/12/2026

- **Ordem:** o Salão Vazio (região 5 e final) vem antes do mural de contratos.
- **Familiares no foco:** pela história. Gato na Floresta e nas Minas, foguinho com `chama-seguida`, sapinho no Pântano e
  livrinho nas Ruínas.
- **Pausa:** o acampamento ganha cena com os bonecos animados, no lugar de só retratos.
- **Balanço:** simular os números de Minas, Pântano e Ruínas e mostrar os ajustes antes de aplicar.
- **Herói (roupas, capa e espada):** adiado de propósito.

As seções 1 a 3 são de 18/12 e não contam as Minas, o Pântano e as Ruínas, que já estão no código.

- **Mural de contratos (AV44 a AV55): descartado.** A gamificação é secundária e não disputa com o propósito do
  aplicativo; o mural de tarefas já concentra os contratos. As menções ao mural de contratos na campanha e nos roteiros
  ficam sem efeito.
- **Volta da Nara:** três focos com quest depois do fim do Salão, ela chega sozinha no acampamento (`nara-fica`, menos no
  Final C, em que Aldren já a traz). As falas são rascunho para revisar.
