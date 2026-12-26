# Fase 17: checklist da base do release

Branch `feat/release-base`, em paralelo com a [Fase 15A](FASE-15A-CHECKLIST.md). Os números entre parênteses são os itens da Fase 17 em
[REQUISITOS.md](REQUISITOS.md). A decisão está na [ADR-025](adr/025-single-owner-session.md). O app é só do dono: sem cadastro.

## Base comum (já pronta, entra na `main` antes das duas branches)

- [x] Guard em toda rota, `@Public()` e `AUTH_REQUIRED`, desligado por padrão (35).
- [x] Pedido com `userId` de outra pessoa é recusado, sem reescrever as rotas antigas (35).
- [x] Com a exigência ligada, o Swagger some e o socket do combate não conecta (35).

## Fatia 1: login (34)

- [x] Senha do dono criada por `npm run auth:password`, no `Backend`, e guardada só como hash (`scrypt`). Trocar a senha encerra as
      sessões. Esqueceu a senha: roda o comando de novo. Mínimo de 12 caracteres.
- [x] `POST /auth/login`, `POST /auth/logout` e `GET /auth/me`. A sessão fica no banco com o token em hash e vale 30 dias.
- [x] O `AuthService` implementa o `SessionResolver` com o cookie `HttpOnly`, `Secure` e `SameSite=Lax`.
- [x] Cinco erros livres por endereço, depois espera de 30 s que dobra até 15 min, com a mesma resposta para qualquer erro.
- [x] Tela de login por cima da página, que continua montada. O pedido recusado espera a senha e é refeito, então nada se perde.
- [x] "Sair do app" nas configurações, só quando a sessão é exigida.

## Fatia 2: o resto do app com sessão (35)

- [x] `http.ts`, o `EventSource`, as ondas do projeto e o canto do Bardo enviam o cookie. A página montada no servidor (SSR) não busca
      nada da API: quem busca é o navegador.
- [x] O socket do combate confere a sessão antes de aceitar a conexão e ignora o `userId` da mensagem.
- [x] Conexão já aberta também cai quando a sessão acaba: o socket confere a cada minuto e os avisos ao vivo a cada 25 s.
- [x] Origens do CORS em `CORS_ORIGINS`, separadas por vírgula. Sem ela, vale a lista do computador.
- [x] `auth-everywhere.integration.spec.ts` percorre todas as rotas: sem sessão, só as quatro públicas respondem; com sessão, rota com
      `:userId` recusa o id de outra pessoa.
- [ ] Rodar um dia no computador com `AUTH_REQUIRED=true`. **Só com o
      Guardião novo ou com ele fechado:** a versão antiga descarta os registros recusados. O app de casa roda assim desde 26/12/2026.

## Fatia 3: segredos e abusos (7, 8, 40)

- [x] Procurar segredo no histórico do Git, porque o repositório é público. Os branches e PRs do GitHub só têm chaves de
      teste.
- [x] Trocar a senha do MongoDB Atlas: ela aparece num commit que existe só num branch local e nunca foi enviado. Trocada em 26/12/2026.
- [x] Cabeçalhos de segurança, limite geral de pedidos (600 por minuto e por endereço, `REQUESTS_PER_MINUTE`) e corpo
      máximo de 1 MB fora das rotas em lote (`Backend/src/common/http/configure-http.ts`).
- [x] Revisar todo `v-html` e texto da IA mostrado na tela. Não há `v-html`, e todo link vindo de pesquisa só abre se for
      http(s).
- [x] Teto diário de gasto com IA, somando todos os modelos: US$ 1 por dia (`AI_DAILY_BUDGET_USD`; 0 desliga a IA paga).
      Ao atingir, o app segue com o modelo grátis e as regras locais, e cria um alerta. O gasto é uma estimativa pela
      tabela de `ai-pricing.ts`, e o dia vira à meia-noite UTC (21h em Brasília). Os scripts rodados à mão no terminal
      ficam fora da conta.
- [x] Na nuvem, o Backend se recusa a subir sem `AUTH_REQUIRED` (`NODE_ENV=production` ou variável da hospedagem).

## Fatia 4: backup (6)

- [x] Backup criptografado com prazo de guarda: `npm run backup` (guia em [BACKUP.md](BACKUP.md)).
- [x] Backup todo dia sozinho, às 3 h, pelo próprio Backend, com aviso se falhar e "Fazer uma agora" em Configurações, Vigília e
      privacidade.
- [ ] Cópias fora do notebook. A pessoa escolheu em 26/12/2026 o segundo HD do computador pessoal, que o Windows ainda não reconhece.
      Até lá, elas ficam no disco do notebook.
- [x] Restauração testada num banco vazio, conferindo a contagem e o conteúdo de cada coleção. Feita em 22/12/2026 com os
      dados reais: 60 coleções e 240 registros (`npm run backup:test`).

## Fatia 5: Guardião (36), depois da Fatia 4 da 15A

- [x] Credencial por aparelho, criada no app já logado, mostrada uma vez e revogável (Configurações, Vigília). Ela só abre as
      5 rotas do Guardião, e trocar a senha do dono cancela todas.
- [x] **Resposta 401 volta para a fila.** Antes o Guardião descartava o registro em qualquer 4xx. Agora 401, 403 e desvios (3xx)
      esperam na fila.
- [x] O Guardião avisa que precisa entrar de novo (cartão, bandeja e janela) e só aceita servidor sem HTTPS se for o próprio
      computador. A credencial fica cifrada pelo Windows.
- [ ] Gerar o `.exe` novo e trocar o que está em uso (com a pessoa).

## Fatia 6: pronto para a nuvem (8, 37, 39, 41)

Branch `feat/cloud-ready`. Guia em [DEPLOY.md](DEPLOY.md).

- [x] Site e API no mesmo endereço, num processo só (`SITE_DIR`, `Backend/src/common/http/site.ts`).
- [x] Imagem Docker, com HTTPS pelo Caddy no servidor próprio. O `start:prod` apontava para o arquivo errado e foi corrigido.
- [x] Imagem montada e testada no GitHub (`build.yml`, trabalho `image`), no PR #82: 92,5 MB de memória em uso, de 512 MB.
- [x] Endereço de quem acessa lido do proxy (`TRUST_PROXY_HOPS`): sem isso, os limites seriam um só para todos.
- [x] `GET /health`, público, para a hospedagem e o aviso de queda.
- [x] Log sem texto pessoal: sem a query dos pedidos, sem resposta da IA, sem nome de prova, tarefa ou pesquisa, e sem o nível de detalhe
      em produção. Uma mensagem de erro ainda pode citar um trecho curto.
- [x] Operador do banco vindo de fora (`$ne`, `$where`) é recusado em qualquer rota. As tentativas feitas antes da barreira não passaram.

## Depois de escolher a hospedagem

- [x] Hospedagem e custo (37), com a pessoa. Comparadas em 23/12/2026: Azure for Students, Heroku com crédito de estudante e Lightsail.
      Em 26/12/2026 o Azure recusou a conta, e a escolha foi o **Heroku**. Depois a pessoa preferiu hospedar
      **em casa, no notebook sem uso**, mantendo o Windows. Instalado e no ar no mesmo dia (guia em [DEPLOY.md](DEPLOY.md)).
- [x] App pronto para o Heroku, branch `feat/heroku`: pedido lento à IA não é cortado aos 30 s, site e API comprimidos, só HTTPS, fuso do
      Brasil e envio pela `main`, desligado até existir a variável `HEROKU_APP`.
- [x] Modo "em casa", branches `feat/home-server` e `feat/notebook-server`: Docker e Tailscale, sem domínio nem porta aberta, com
      atualização de madrugada que volta sozinha se a versão nova não subir.
- [x] Backup diário (Fatia 4).
- [x] Mudança dos dados reais (38): eles não saíram do lugar. O banco já estava no Atlas, e o app de casa usa o mesmo desde 26/12/2026.
- [x] Versão nova publicada só com tudo verde (39), branch `ci/publish-only-when-green`: a etiqueta `latest`, que os servidores baixam,
      espera todas as verificações daquele commit no GitHub. A volta à versão anterior já funcionava.
- [x] Ambiente de teste separado do de uso (39), branch `feat/test-environment`: o Backend de desenvolvimento abre outro banco. A volta à
      versão anterior virou um comando só.
- [ ] Copiar os dados de uso para o banco de teste, com `npm run testdb:copy` (com a pessoa).
- [x] Só o servidor de uso cuida de lembretes, fila e regras, branch `feat/outage-alert`: o Backend de desenvolvimento, no mesmo banco,
      tomava os lembretes e não os entregava.
- [x] Sinal de vida do app e aviso quando ele cai ou começa a dar erro (41), mesma branch.
- [ ] Criar a conta no serviço que recebe o sinal e testar o e-mail (com a pessoa).

## Fechamento

- [ ] Decidir o destino dos dados de teste no banco real (com a pessoa, que deixou a escolha para o release). São seis tarefas de
      18/12/2026: Quest difícil ansiosa, Tarefa curta entediante, Redação 1, 2 e 3 e Arquitetar módulo crítico. Em 26/12/2026 elas
      respondiam por 354 dos 528 XP e 62 das 97 moedas do herói, além de crônicas, pomodoros e alertas. Dá para deixar como está,
      apagar com tudo o que elas criaram ou recomeçar o herói do zero.
- [ ] `Backend`, `Frontend` e `Desktop`: testes, lint e build.
- [x] Tentar usar a API sem entrar: tudo, menos o que é público, responde 401. Conferido em 26/12/2026 no app de casa: de 181 rotas
      pedidas sem login, só `/health` e `/auth/me`, que são públicas, responderam. As que gravam ou chamam a IA ficaram com o teste
      automático (`auth-everywhere.integration.spec.ts`), que percorre todas.
- [x] Tabela da Fase 17 em `REQUISITOS.md` atualizada e ADR-025 "Aceita" (26/12/2026).
