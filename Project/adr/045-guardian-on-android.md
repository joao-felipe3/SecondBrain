# ADR-045: O Guardião no Android

- **Status**: 🟡 Proposto (28/12/2026), até funcionar no aparelho
- **Contexto**: a Fase 17 (item 18) pede o Guardião no celular com as regras do computador (ADR-019).

## Decisão

- **Ver o app da frente pelo uso de apps** (`UsageStats`), e não por Acessibilidade. A Acessibilidade é mais rápida, mas lê o que está
  na tela, o Android a bloqueia para APK instalado por fora e as lojas a restringem.
- **Um serviço em primeiro plano** olha a cada segundo, só com a tela acesa, e abre a tela da intenção. Para abri-la de fora do app, o
  Android exige "aparecer sobre outros apps".
- **As mesmas regras**: o celular lê `guardian/sync` e decide como o computador. O que a lista conhece por site vale pelo app do mesmo
  serviço; para outro app, a fonte `app` leva o nome do pacote.
- **Credencial de aparelho**, a mesma do computador (ADR-025): criada ao ligar, cancelada ao desligar, guardada na área privada do app.
- `client=phone` na sincronização: o celular não se passa pelo computador na trava das fontes.

## Primeira parte

Tela da intenção no foco, na pausa e nas regras "mostrar a intenção", dentro do horário, com as três saídas e o registro da escolha.

## Ainda não

- Bloqueio duro (contrato, trava das fontes, escalada), passes e emergência.
- Cotas e tempo por categoria (o celular não envia sinais).
- Bloqueio de sites no navegador (VPN local).
- Fila para o registro sem rede.

## Consequências

- Duas permissões que a pessoa dá nas telas do Android, e uma notificação fixa discreta.
- A regra de quando mostrar existe em Rust e em Java: quem mudar uma muda a outra (`GuardianRules.java`, com teste).
- Economia de bateria do fabricante pode encerrar o serviço.
