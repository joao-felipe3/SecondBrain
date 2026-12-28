# ADR-045: O Guardião no Android

- **Status**: 🟡 Proposto (28/12/2026), até funcionar no aparelho
- **Contexto**: a Fase 17 (item 18) pede o Guardião no celular com as regras do computador (ADR-019).

## Decisão

- **Ver o app da frente pelo uso de apps** (`UsageStats`), e não por Acessibilidade. A Acessibilidade é mais rápida, mas lê o que está
  na tela, o Android a bloqueia para APK instalado por fora e as lojas a restringem. Ela só entra para os sites, abaixo.
- **Um serviço em primeiro plano** olha a cada segundo, só com a tela acesa, e abre a tela da intenção. Para abri-la de fora do app, o
  Android exige "aparecer sobre outros apps".
- **As mesmas regras**: o celular lê `guardian/sync` e decide como o computador. O que a lista conhece por site vale pelo app do mesmo
  serviço; para outro app, a fonte `app` leva o nome do pacote.
- **Credencial de aparelho**, a mesma do computador (ADR-025): criada ao ligar, cancelada ao desligar, guardada na área privada do app.
- `client=phone` na sincronização: o celular não se passa pelo computador na trava das fontes.

## O que faz

- Tela da intenção no foco, na pausa (com a lista da Pausa Limpa) e nas regras, dentro do horário, com as três saídas.
- **Cotas**: conta o tempo por categoria, envia como o computador e mostra o aviso de cota.
- **Bloqueio duro**: trava das fontes (com passes), contrato de foco e escalada no dia, sempre com a **emergência**, que vale
  na hora, mesmo sem rede. Fechar a tela não abre o app: ela volta.
- Fila no aparelho para o que não chegou ao servidor.
- **Quebras do contrato** (registra, não impede): desligar no app, tirar uma permissão, forçar a parada, pausar o
  monitoramento ou mexer no relógio. O Android encerrar o serviço por conta própria, ou o celular reiniciar, não conta.
- **Sites no Chrome**, com a permissão de Acessibilidade, opcional e escolhida pela pessoa (28/12/2026). A VPN local prevista no
  requisito não cabe aqui: o Android aceita uma VPN por vez, e o Tailscale, que leva o app ao servidor, já é uma. O serviço recebe só
  os eventos do Chrome, lê só a barra de endereço, guarda o domínio em memória e não o envia, nem com os detalhes ligados.

## Ainda não

- Sites fora do Chrome, e o canal de estudo do YouTube, que o celular não sabe reconhecer: uma fonte `youtube.com` cobre o
  site inteiro.
- Fechar o app bloqueado: o Android não deixa; a tela volta por cima.

## Consequências

- Duas permissões que a pessoa dá nas telas do Android, e uma notificação fixa discreta.
- A regra de quando mostrar existe em Rust e em Java: quem mudar uma muda a outra (`GuardianRules.java`, com teste).
- Economia de bateria do fabricante pode encerrar o serviço.
