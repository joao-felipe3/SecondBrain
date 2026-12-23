# ADR-027: Trava das fontes, aberta por recompensas (extensão da Fase 6)

- **Status**: 📝 Proposto
- **Data**: 2026-12-23
- **Domínio**: Backend, Frontend, Cliente desktop e Extensão

## 1. Contexto

As recompensas da Taverna só descontavam moedas. O usuário quer que elas sejam o que ele gosta de fazer (ler mangá, ver
vídeos) e que a fonte só abra depois do resgate, para tirar dela o foco do dia. A [ADR-019](019-os-guardian-friendly-default-and-opt-in-executioner.md)
previa bloqueio duro só por janelas curtas e escolhidas na hora. Aqui o combinado se repete todo dia, então precisa de
limites próprios.

## 2. Decisão

1. **Acordo diário com validade.** A trava vem desligada. Ligar mostra o que muda e pede confirmação; vale 30 dias e, sem
   renovação, desliga. Ela nunca se liga sozinha nem por sugestão da IA. Em dias sem trabalho nem aula, só com opção
   ligada.
2. **Só tranca o que tem como abrir.** As fontes são os sites e programas das recompensas ativas. A lista fixa da ADR-019
   nunca é trancada. A whitelist da pessoa não vale contra a fonte que ela mesma trancou.
3. **A ordem é emergência → foco e contrato → passe → trava.**
   - A emergência abre tudo até o fim do dia, em um clique e sem rede. Só é registrada.
   - Foco e contrato seguram o passe, que guarda o tempo que faltava. A pausa do cronômetro, não.
   - O passe abre só as fontes da recompensa dele, e nenhuma outra regra as cobre enquanto ele corre.
   - A trava não tem "deixar passar" nem "5 minutos e volto". Fechar a tela é voltar.
4. **Endurecer vale na hora; afrouxar, no dia seguinte.** Isso inclui criar uma recompensa mais barata para uma fonte já
   trancada, que seria um atalho.
5. **Há sempre uma saída sem moedas.** Um passe grátis de 10 minutos por dia, a emergência e, com Energia ou Sanidade
   críticas, a oferta de abrir mão da trava naquele dia.
6. **O Backend decide, o cliente executa.** Janelas (de ontem a amanhã), fontes e passes vêm na sincronização, e o cliente
   segue com a última que recebeu. Começar um passe exige rede, porque é o servidor que confere o limite do dia.
7. **Pausar o Guardião abre as fontes.** Pausado, ele não consulta a janela ativa, e essa promessa de privacidade vale mais
   que a trava. O menu avisa antes, e o app deixa de dizer que algo está trancado.
8. **Sem moedas, sem trava.** Com a gamificação desligada ou pausada, a trava para junto.

## 3. Drivers

- Uma pausa para pensar basta. Quem quiser burlar consegue (outro navegador, celular, fechar o Guardião), e tentar impedir
  isso custaria mais do que ajuda.
- Bloqueio sem saída é perigoso e gera rejeição ao app.
- A gamificação continua secundária: nenhuma tela nova, só a Taverna, a aba do Guardião e a tela dele.

## 4. Onde no código

- `Backend/src/gamification/`: `source-lock.util.ts` (janela, o que é afrouxar), `source-lock.service.ts` (o combinado) e
  `reward-passes.service.ts` (os passes, na fila de moedas da pessoa).
- `Backend/src/monitoring/`: `source-unlock.service.ts` junta a trava com o foco e o contrato, e
  `source-lock.controller.ts` expõe `monitoring/:userId/guardian/lock`.
- `Desktop/src-tauri/src/lock.rs`: a ordem do item 3, sem janela nem rede. `agent.rs` aplica e guarda a emergência em
  `lock.json`.
- `Extension/blocked.js`: a página que cobre o site.
- `Frontend/`: `PassShelf.vue` na Taverna e `SourceLockCard.vue` na aba do Guardião.

## 5. Consequências

- **Positivas**: a recompensa passa a valer algo de verdade, e o custo de abrir uma distração fica visível.
- **Trade-offs**:
  - A credencial do Guardião ganhou três rotas (emergência, começar passe e passe grátis). Quem a tiver consegue abrir as
    fontes, mas não gastar moedas nem mudar o combinado.
  - As rotas novas usam o prefixo `monitoring/:userId/guardian` das vizinhas, e não `@CurrentUser()`, como pede a ADR-025
    para rota nova. O guard dela confere o dono do mesmo jeito.
  - Pausar e desligar o monitoramento são atalhos conhecidos e aceitos.
  - No fim do passe só a aba à vista é coberta. Um vídeo tocando em outra aba continua até a pessoa voltar a ela.
  - Voltar a um site recarrega a página: o endereço se mantém, a posição na tela depende do site.

## 6. Validação

- Testes em `source-lock*.spec.ts` (Backend e Frontend), em `lock.rs`, `block.rs` e `agent.rs`, e em
  `Extension/tests/lib.test.mjs`.
- Os seis cenários de "Como saber que ficou pronto", na extensão da Fase 6 em `REQUISITOS.md`.

## 7. ADRs Relacionadas

- [ADR-019](019-os-guardian-friendly-default-and-opt-in-executioner.md) · [ADR-023](023-hero-vitals-and-shared-contracts.md) ·
  [ADR-025](025-single-owner-session.md)
