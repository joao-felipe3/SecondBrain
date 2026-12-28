# Colocar o app na nuvem

O app inteiro vira uma imagem Docker com **um processo só**: o Backend entrega o site pronto e a API em `/api`. Com isso o cookie da sessão
vale para os dois, não há CORS e o app cabe em 512 MB (medido: 120 a 190 MB com uma pessoa). O banco continua no MongoDB Atlas. Redis não é
necessário.

| Arquivo                      | Para quê                                                                                                |
| ---------------------------- | ------------------------------------------------------------------------------------------------------- |
| `Dockerfile`                 | Monta o site e o Backend. Já liga `AUTH_REQUIRED` e o modo produção                                     |
| `deploy/compose.yml`         | Servidor próprio (Azure, Lightsail): o app e o Caddy, que cuida do HTTPS                                |
| `deploy/notebook/`           | Em casa: só o app, com o backup do dia e a atualização de madrugada. Quem cuida do HTTPS é o Tailscale  |
| `deploy/lightsail-launch.sh` | Prepara o servidor do Lightsail sozinho: Docker, folga de memória e os arquivos desta pasta             |
| `deploy/heroku.sh`           | Envia ao Heroku a imagem já testada. Roda no `build.yml`, desligado até existir a variável `HEROKU_APP` |
| `deploy/wait-for-checks.mjs` | Segura a publicação até todas as verificações do commit passarem. Roda no `build.yml`                   |
| `deploy/env.example`         | As variáveis a preencher no servidor                                                                    |

A imagem é montada e testada no GitHub a cada PR (`build.yml`, trabalho `image`), com limite de 512 MB e também atrás do Caddy, como no
servidor. Na `main`, ela fica guardada em `ghcr.io/joao-felipe3/secondbrain`, com o número do commit como etiqueta. A etiqueta `latest`,
que os servidores baixam, só passa para ela quando **todas as verificações daquele commit** passam no GitHub (trabalho `publish`), uns 10
minutos depois do merge.

## Antes de publicar

- [x] Trocar a senha do banco no Atlas.
- [x] Rodar `npm run backup` no `Backend`.
- [x] Criar a senha do app com `npm run auth:password` no `Backend`. Como o banco é o mesmo, ela já vale na nuvem.
- [x] Avisos no celular: criar as chaves com `npm run push:keys` no `Backend` e copiar as três linhas `VAPID_` para o `.env` do servidor.
      Em casa, o passo 3 as leva sozinho.
- [ ] No Atlas, com servidor próprio, liberar só o IP fixo dele e tirar o acesso de qualquer endereço (`0.0.0.0/0`). No Heroku não há IP
      fixo; ver o passo 4 dele.
- [ ] Atualizar o Backend do computador: as versões de até 26/12/2026 abrem o banco de uso, tomam os lembretes do servidor e não os
      entregam. As novas abrem o [ambiente de teste](#ambiente-de-teste).

## Em casa, no notebook com Windows (escolhido em 26/12/2026)

O app roda no Docker de um notebook sempre ligado. O **Tailscale** liga os aparelhos da pessoa numa rede só deles e dá o HTTPS: não há
domínio, porta aberta no roteador nem tela de login na internet. Quem não está nessa rede não chega ao app.

O Docker fica no Ubuntu do Windows (WSL), sem o Docker Desktop, que gasta mais memória e só abre depois que alguém entra na conta.

### Preparar (uma vez, com a pessoa)

Os comandos são do PowerShell, na raiz do repositório.

1. **Ubuntu e Docker.** `wsl --install -d Ubuntu-22.04`, com o `systemd` ligado em `/etc/wsl.conf`. Nele, o Docker do
   [repositório oficial](https://docs.docker.com/engine/install/ubuntu/).
2. **Senha dos backups.** Em `Backend/.env`, preencher `BACKUP_PASSPHRASE`, com 16 caracteres ou mais, e guardá-la num gerenciador de
   senhas. Se já houver backups, usar a mesma. Sem ela, a cópia diária fica desligada.
3. **Instalar.** `node deploy/notebook/install.mjs` leva ao Ubuntu os arquivos desta pasta e, do `Backend/.env`, só o que o app precisa.
   Também agenda a atualização. Repita quando mudar uma senha, uma chave ou estes arquivos.
4. **Ligar.** `wsl -d Ubuntu-22.04 -u root --exec sh /opt/secondbrain/update.sh`. O app responde em <http://localhost:3100>, só neste
   computador; a porta 3000 fica livre para o desenvolvimento.
5. **Preparar o Windows.** Num PowerShell **de administrador**:
   `powershell -ExecutionPolicy Bypass -File deploy\notebook\start-with-windows.ps1`. Ele cria a tarefa que liga o Ubuntu na partida, sem
   ninguém entrar na conta, e o mantém ligado: sem uso, o Windows o desligaria em menos de um minuto. Também impede o notebook de dormir na
   tomada, mesmo com a tampa fechada, desliga a "inicialização rápida" e mantém o relógio certo pela internet.
6. **Tailscale,** no notebook, no computador e no celular, com a mesma conta. No painel dele:
   - em _Machines_, um nome neutro para o notebook, porque o nome vira parte do endereço e fica num registro público de certificados;
   - também em _Machines_, _Disable key expiry_: sem isso, o notebook sai da rede depois de 180 dias;
   - em _DNS_, _Enable HTTPS_.
7. **Endereço.** No notebook, `tailscale set --unattended=true`, para conectar mesmo sem ninguém na conta, e `tailscale serve --bg 3100`,
   que mostra o endereço, terminado em `.ts.net`. Os dois valem também depois de reiniciar. Pôr o endereço em `/opt/secondbrain/.env` e
   repetir o passo 4:

   ```sh
   SITE_ORIGINS=https://nome.exemplo.ts.net,http://localhost:3100
   ```

8. **Backups em outro disco** (opcional). As cópias ficam em `/opt/secondbrain/backups`, no disco do próprio notebook. Para usar outro
   disco ligado a ele, pôr a pasta no mesmo arquivo: `BACKUP_FOLDER=/mnt/d/SecondBrain/backups` é a `D:\SecondBrain\backups` do Windows.
9. **Aviso de queda.** Um notebook desligado não avisa ninguém: quem avisa é um serviço de fora, quando o sinal do app para de chegar.
   - em <https://healthchecks.io> (gratuito), criar a conta com o e-mail que a pessoa mais olha;
   - _Add Check_, com _Period_ de 5 minutos e _Grace Time_ de 15 minutos;
   - em _Integrations_, conferir que o e-mail está ligado;
   - copiar o endereço do sinal (_ping URL_) para `HEARTBEAT_URL`, em `Backend/.env`, e repetir os passos 3 e 4;
   - testar de verdade: desligar o app, como em "Dia a dia", e esperar o e-mail, que chega em uns 20 minutos. Depois, o passo 4.
10. **Teste final.** Desligar e ligar o notebook, não entrar no Windows, esperar uns 6 minutos e abrir o app pelo celular, fora do Wi-Fi de
    casa.

### Dia a dia

- **Atualizar:** sozinho, todo dia às 4h30, depois do backup das 3 h. Para não esperar, o comando do passo 4. O histórico fica em
  `/opt/secondbrain/update.log`.
- **Versão que não abre:** se a nova não responder em 3 minutos, volta sozinho para a anterior e tenta de novo na noite seguinte.
- **Versão que abre com defeito:** `wsl -d Ubuntu-22.04 -u root --exec sh /opt/secondbrain/update.sh anterior`. O app volta na hora e
  fica na versão anterior, também de madrugada, até alguém repetir o passo 4.
- **Voltar a uma versão mais antiga:** em `/opt/secondbrain/.env`, `APP_IMAGE=ghcr.io/joao-felipe3/secondbrain:<número do commit>`, e repetir
  o passo 4. Ele para de atualizar até essa linha sair.
- **Verificação vermelha no GitHub:** aquela versão não chega ao notebook, que fica com a última aprovada. Se a falha foi passageira, em
  _Actions_, usar _Re-run failed jobs_ na que falhou e, quando ela passar, no _Build & Bundle Check_.
- **Ver o que houve:** `wsl -d Ubuntu-22.04 -u root --exec docker logs --tail 100 secondbrain-app-1`.
- **Avisos com o app fechado:** `npm run push:keys` no `Backend`, uma vez só, e repetir os passos 3 e 4. Depois, em cada aparelho,
  _Configurações → Avisos → Ativar neste aparelho_ e _Enviar teste_. O aviso chega mesmo com o Tailscale desligado; abrir o app e os botões
  _Concluir_ e _Adiar_ precisam dele ligado.
- **Editar o `.env`:** `wsl -d Ubuntu-22.04 -u root --exec nano /opt/secondbrain/.env`.
- **Desligar:** `wsl -d Ubuntu-22.04 -u root --cd /opt/secondbrain --exec docker compose down`. O passo 4 liga de novo.

### O que saber

- **O IP de casa muda.** Se o Atlas só aceita o IP atual, o app para quando ele mudar, e é preciso atualizar em _Network Access_.
- **O webhook do GitHub não chega,** porque o app não está na internet. O mesmo vale para o Claude no navegador ou no celular.
- **Os dados ficam em dois lugares:** no Atlas e na pasta dos backups. Se a cópia do dia falhar, sai um aviso no painel de
  alertas.
- **O aviso de queda** chega por e-mail uns 20 minutos depois do último sinal, ou logo que houver 3 erros em 15 minutos ou o banco não
  responder. Ele não percebe o Tailscale parado: o app continua de pé, mas os aparelhos não chegam a ele. Para fora vão só a contagem e
  as rotas com erro, como `GET /tasks/:id`, sem nada do que a pessoa escreveu.
- **O Windows 10 não recebe mais atualizações de segurança gratuitas.** Use o notebook só como servidor.
- **Bateria:** sempre na tomada, limitar a carga (60 a 80%) se o notebook permitir.

Instalado em 26/12/2026: abre pelo endereço do Tailscale e volta sozinho depois de reiniciar o Windows, em uns 5 minutos. O GitHub testa a
cada PR a instalação, a atualização, a volta de uma versão quebrada e o backup do dia.

### Avisos no app Android

1. No [console do Firebase](https://console.firebase.google.com), abra o projeto e vá em **Configurações do projeto →
   Contas de serviço → Gerar nova chave privada**.
2. Essa chave manda avisos em seu nome: não a envie a ninguém nem a ponha no git. Renomeie o arquivo para
   `firebase-service-account.json` e coloque na pasta `Backend` do repositório, no notebook.
3. Na raiz do repositório, rode `node deploy/notebook/install.mjs` e depois a atualização
   (`wsl -d Ubuntu-22.04 -u root --exec sh /opt/secondbrain/update.sh`).

## Lightsail (reserva)

O Lightsail é um computador alugado, sempre ligado, com preço fixo por mês. Começar pelo plano de **US$ 5** (512 MB de memória, 20 GB de
disco, IPv4), em **São Paulo**, e medir. O valor é por hora de existência: **parado também cobra**; só apagar a instância encerra a conta.

### Preparar (uma vez, com a pessoa)

1. **Aviso de gasto.** Em _Billing and Cost Management → Budgets_, criar um orçamento mensal de US$ 10 com aviso por e-mail.
2. **Imagem.** Nada a fazer: o pacote `secondbrain` no GitHub é público e só tem o que já está neste repositório, sem senhas.
3. **Servidor.** Em <https://lightsail.aws.amazon.com>, _Create instance_: região _São Paulo_, _Linux/Unix_, _OS Only_, **Ubuntu 24.04**. Em
   _Add launch script_, colar o conteúdo de `deploy/lightsail-launch.sh`. Rede _Dual-stack_ e o plano de US$ 5.
4. **IP fixo.** Em _Networking → Create static IP_, prender um à instância. É grátis enquanto estiver preso.
5. **Portas.** Na aba _Networking_ da instância, em _IPv4 Firewall_: acrescentar _HTTPS_ (443), manter _HTTP_ (80, usada para o certificado)
   e, em _SSH_ (22), restringir a _Allow Lightsail browser SSH_. Fazer o mesmo em _IPv6 Firewall_.
6. **Domínio.** Criar um registro `A` apontando para o IP fixo.
7. **Banco.** No Atlas, em _Network Access_, acrescentar o IP fixo e o do computador de casa. Conferir que os dois conectam e só então tirar
   `0.0.0.0/0`.
8. **Senhas.** Em _Connect using SSH_, no navegador:

   ```sh
   sudo cloud-init status --wait
   nano /opt/secondbrain/.env
   ```

   Preencher `SITE_ADDRESS`, `MONGODB_URI` e `GEMINI_API_KEY`; os outros são opcionais. O Compose interpreta `$`, então a senha do banco
   deve ter só letras e números.

9. **Ligar.**

   ```sh
   cd /opt/secondbrain && docker compose up -d
   docker compose logs -f
   ```

10. Conferir `https://seu-dominio/api/health`: responde `{"status":"ok"}`.

### Dia a dia

- **Atualizar** depois de um merge na `main`:
  `cd /opt/secondbrain && docker compose pull && docker compose up -d && docker image prune -af`.
- **Voltar atrás:** em `.env`, trocar `latest` em `APP_IMAGE` pelo número do commit e repetir `docker compose up -d`.
- **Medir a memória:** `free -m` e `docker stats --no-stream`. Aperto: `available` abaixo de uns 60 MB com o app em uso, ou o app
  reiniciando sozinho (`docker ps` mostra há quanto tempo está de pé).
- **Ampliar para 1 GB (US$ 7):** desligar o app, criar um _snapshot_ da instância, criar outra a partir dele no plano maior, passar o IP
  fixo para ela, refazer as portas do passo 5 e apagar a antiga. O contrário não dá: uma cópia não vira um servidor menor.
- **Parar a cobrança:** apagar a instância, o IP fixo e as cópias (_snapshots_). O IP fixo solto é cobrado. Os dados não se perdem, porque
  ficam no Atlas.

Ainda não testado no Lightsail de verdade.

## Outro servidor próprio

1. Servidor Linux com Docker, IP fixo e as portas 80 e 443 abertas. A 22 (SSH), só para o seu endereço.
2. Apontar o domínio para o IP (registro `A`).
3. Copiar a pasta `deploy/` para o servidor e `env.example` para `.env`, preenchido.
4. A imagem vem do registro do GitHub (`APP_IMAGE`). Montar no próprio servidor não cabe em 1 GB.
5. `docker compose up -d`. O Caddy busca o certificado sozinho.
6. Conferir `https://seu-dominio/api/health`: responde `{"status":"ok"}`.

## Heroku (à espera do crédito)

Pedido do crédito feito em 26/12/2026, ainda sem resposta. Crédito de estudante do GitHub:
US$ 13 por mês, por 24 meses. O app usa um dyno **Basic**, de US$ 7 por mês, sempre ligado. O Heroku pede um cartão e cobra nele o que
passar do crédito. No fim dos 24 meses, a cobrança passa para o cartão se o app continuar ligado.

### Preparar (uma vez, com a pessoa)

1. Entrar em <https://www.heroku.com/github-students> com o GitHub, cadastrar o cartão e esperar a aprovação do crédito. **Só criar o app
   depois** de o crédito aparecer em _Account settings → Billing_.
2. Criar o app em <https://dashboard.heroku.com/new-app>, na região **United States**. Não conectar o GitHub nem acrescentar add-ons.
3. Em _Settings → Config Vars_, preencher:

   | Variável                                                 | Valor                                                      |
   | -------------------------------------------------------- | ---------------------------------------------------------- |
   | `MONGODB_URI`                                            | a conexão do Atlas, **já com a senha nova**                |
   | `GEMINI_API_KEY`, `AI_DAILY_BUDGET_USD`                  | os mesmos do `Backend/.env`                                |
   | `TRUST_PROXY_HOPS`                                       | `1`                                                        |
   | `CORS_ORIGINS`                                           | o endereço do app, com `https://` e sem barra no fim       |
   | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | opcionais, os mesmos do `Backend/.env` (avisos no celular) |

   Não criar `PORT`, `AUTH_REQUIRED` nem `NODE_ENV`: o Heroku e a imagem já cuidam deles.

4. No Atlas, em _Network Access_, liberar `0.0.0.0/0`. O Heroku não tem IP fixo nesse plano, então **quem protege o banco é só a senha**:
   ela precisa ser longa e gerada, e o usuário do banco deve ter acesso só a este banco.
5. No GitHub, em _Settings → Secrets and variables → Actions_ do repositório:
   - em _Secrets_, `HEROKU_API_KEY`, com a chave de _Account settings → API Key_ do Heroku;
   - em _Variables_, `HEROKU_APP`, com o nome do app. **É esta que liga o envio.**
6. Em _Actions → Build & Bundle Check_, usar _Run workflow_ na `main`.
7. Conferir `https://endereço-do-app/api/health`: responde `{"status":"ok"}`.

Daí em diante, cada merge na `main` publica a imagem nova (`deploy/heroku.sh`), se todas as verificações passarem. Apagar a variável
`HEROKU_APP` desliga o envio; o app continua no ar. Para tirar do ar, _Resources_ e desligar o dyno.

### O que o Heroku muda

- **Demora.** Os servidores ficam nos Estados Unidos. Se o banco estiver no Brasil, cada consulta vai e volta. Se incomodar, criar um banco
  no Atlas em `us-east-1` e levar os dados com `backup` e `backup:restore`.
- **Pedido lento.** O Heroku corta quem não responde em 30 s. Um pedido à IA que demora começa a responder aos 20 s
  (`keep-slow-responses.ts`), e um erro que venha depois chega em `lateError`.
- **Reinício diário.** O app reinicia uma vez por dia, em segundos. Os avisos e as filas ficam no banco e continuam de onde pararam.
- **Fuso.** A imagem usa `America/Sao_Paulo`; mude com a variável `TZ`.
- **Voltar atrás:** em _Activity_, _Roll back_ na versão anterior.

Ainda não testado no Heroku de verdade.

## Ambiente de teste

No computador, o Backend abre outro banco, no mesmo Atlas e com o mesmo nome mais `-teste`. O que se faz em `localhost` não aparece no app, e
uma etiqueta amarela no topo da tela diz "Ambiente de teste". Ele começa vazio.

- **Testar com os dados de verdade:** `npm run testdb:copy` no `Backend`. Apaga o que há no banco de teste e põe nele uma cópia do de uso,
  que só é lido. Sessões, chaves e aparelhos ligados ficam de fora, para um teste não chegar ao celular.
- **Lembretes, fila e regras** não rodam nele. Para testá-los, `BACKGROUND_WORK=true` no `Backend/.env`.
- **A IA cobra igual.** O limite de gasto por dia do ambiente de teste é separado e se soma ao do app.
- **Abrir o banco de uso no computador,** por exemplo se o servidor parar de vez: `REAL_DATABASE=true` no `Backend/.env`. Com o servidor
  desligado, também `BACKGROUND_WORK=true`; com ele no ar, nunca, porque os dois disputariam os lembretes.
- **Se o Atlas recusar o banco novo,** em _Database Access_, dar ao usuário _Read and write to any database_.

## Guardião

Na janela dele, em Conexão, o endereço do servidor é `https://seu-dominio/api`, com `/api` no fim, e o do site, `https://seu-dominio`. A
credencial se cria em Configurações, Vigília.

## Voltar atrás

Em casa, `update.sh anterior` ([Dia a dia](#dia-a-dia)). Nos outros, a etiqueta do commit anterior em `APP_IMAGE`. O banco não muda de lugar:
se o servidor parar de vez, o app roda no computador com o banco de uso (ver [Ambiente de teste](#ambiente-de-teste)).
