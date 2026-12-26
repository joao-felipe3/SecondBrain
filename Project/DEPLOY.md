# Colocar o app na nuvem

O app inteiro vira uma imagem Docker com **um processo só**: o Backend entrega o site pronto e a API em `/api`. Com isso o cookie da sessão
vale para os dois, não há CORS e o app cabe em 512 MB (medido: 120 a 190 MB com uma pessoa). O banco continua no MongoDB Atlas. Redis não é
necessário.

| Arquivo                      | Para quê                                                                                                |
| ---------------------------- | ------------------------------------------------------------------------------------------------------- |
| `Dockerfile`                 | Monta o site e o Backend. Já liga `AUTH_REQUIRED` e o modo produção                                     |
| `deploy/compose.yml`         | Servidor próprio (Azure, Lightsail): o app e o Caddy, que cuida do HTTPS                                |
| `deploy/compose.home.yml`    | Em casa: só o app; quem cuida do HTTPS é o Tailscale. Guarda também o backup do dia                     |
| `deploy/update.ps1`          | Em casa: baixa a versão nova e volta para a anterior se ela não subir                                   |
| `deploy/lightsail-launch.sh` | Prepara o servidor do Lightsail sozinho: Docker, folga de memória e os arquivos desta pasta             |
| `deploy/heroku.sh`           | Envia ao Heroku a imagem já testada. Roda no `build.yml`, desligado até existir a variável `HEROKU_APP` |
| `deploy/env.example`         | As variáveis a preencher no servidor                                                                    |

A imagem é montada e testada no GitHub a cada PR (`build.yml`, trabalho `image`), com limite de 512 MB e também atrás do Caddy, como no
servidor. Na `main`, ela fica guardada em `ghcr.io/joao-felipe3/secondbrain`, com as etiquetas `latest` e o número do commit.

## Antes de publicar

- [ ] Trocar a senha do banco no Atlas.
- [ ] Rodar `npm run backup` no `Backend`.
- [ ] Criar a senha do app com `npm run auth:password` no `Backend`. Como o banco é o mesmo, ela já vale na nuvem.
- [ ] Avisos no celular: criar as chaves com `npm run push:keys` no `Backend` e copiar as três linhas `VAPID_` para o `.env` do servidor.
- [ ] No Atlas, com servidor próprio, liberar só o IP fixo dele e tirar o acesso de qualquer endereço (`0.0.0.0/0`). No Heroku não há IP
      fixo; ver o passo 4 dele.
- [ ] Não deixar o Backend do computador ligado junto com o do servidor: os dois disparariam os mesmos lembretes.

## Em casa, no notebook com Windows (escolhido em 26/12/2026)

O app roda no Docker de um notebook sempre ligado. O **Tailscale** liga os aparelhos da pessoa numa rede só deles e dá o HTTPS: não há
domínio, porta aberta no roteador nem tela de login na internet. Quem não está nessa rede não chega ao app.

### Preparar (uma vez, com a pessoa)

1. **Programas no notebook.** [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/), grátis para uso pessoal
   (pede 8 GB de memória e a virtualização ligada na BIOS), e [Tailscale](https://tailscale.com/download). No Docker, em _Settings →
   General_, ligar _Start Docker Desktop when you sign in to your computer_.
2. **Tailscale nos outros aparelhos.** No computador e no celular, com a mesma conta. O nome do notebook vira parte do endereço e fica num
   registro público de certificados: use um nome neutro.
3. **Pasta do app.** No PowerShell do notebook:

   ```powershell
   mkdir C:\SecondBrain; cd C:\SecondBrain
   $base = 'https://raw.githubusercontent.com/joao-felipe3/SecondBrain/main/deploy'
   curl.exe -fsS "$base/compose.home.yml" -o compose.yml
   curl.exe -fsS "$base/update.ps1" -o update.ps1
   curl.exe -fsS "$base/env.example" -o .env
   ```

4. **Endereço.** `tailscale serve --bg 3000`. Na primeira vez, ele pede para ligar o HTTPS num link. O endereço que aparece, terminado em
   `.ts.net`, é o do app. Vale também depois de reiniciar.
5. **Senhas.** `notepad .env`: preencher `SITE_ADDRESS` (sem `https://`), `MONGODB_URI`, `GEMINI_API_KEY` e `BACKUP_PASSPHRASE`. Usar a
   mesma senha de backup do `Backend/.env` do computador, ou guardar a nova num gerenciador de senhas. Em `BACKUP_FOLDER`, a pasta das
   cópias no **segundo HD** do notebook, escolhido pela pessoa: `D:/SecondBrain/backups`, com a letra que aparece em _Este Computador_.
6. **Ligar.** `powershell -ExecutionPolicy Bypass -File update.ps1`. Conferir `https://endereço/api/health`: responde `{"status":"ok"}`.
7. **Atualizar sozinho,** todo dia às 4h30, depois do backup das 3 h:

   ```powershell
   $acao = New-ScheduledTaskAction -Execute powershell.exe `
     -Argument '-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File C:\SecondBrain\update.ps1'
   Register-ScheduledTask -TaskName 'SecondBrain - atualizar' -Action $acao `
     -Trigger (New-ScheduledTaskTrigger -Daily -At 4:30) `
     -Settings (New-ScheduledTaskSettingsSet -StartWhenAvailable)
   ```

8. **Não dormir,** nem com a tampa fechada:

   ```powershell
   powercfg /change standby-timeout-ac 0
   powercfg /change hibernate-timeout-ac 0
   powercfg /setacvalueindex SCHEME_CURRENT SUB_BUTTONS LIDACTION 0
   powercfg /setactive SCHEME_CURRENT
   ```

9. **Tailscale sempre ligado.** No ícone dele, _Preferences → Run unattended_. No painel do Tailscale, em _Machines_, _Disable key expiry_
   do notebook: sem isso, ele sai da rede depois de 180 dias.
10. **Teste final.** Reiniciar o notebook, entrar no Windows, esperar uns minutos e abrir o app pelo celular fora do Wi-Fi de casa.

### Dia a dia

- **Atualizar agora,** sem esperar a madrugada: o comando do passo 6. O histórico fica em `update.log`.
- **Versão com defeito:** se a nova não responder em 3 minutos, o script volta sozinho para a anterior e tenta de novo na noite seguinte.
- **Voltar a uma versão escolhida:** em `.env`, trocar `latest` em `APP_IMAGE` pelo número do commit e repetir o passo 6. Com o número, ele
  para de atualizar até voltar para `latest`.
- **Ver o que houve:** `docker compose logs --tail 100`, na pasta do app.

### O que saber

- **O Docker Desktop só abre depois que alguém entra no Windows.** Se uma atualização reiniciar o notebook, o app fica fora do ar até lá.
  Entrar sozinho (_login automático_) resolve, mas quem pegar o notebook entra também. É escolha da pessoa.
- **O IP de casa muda.** Se o Atlas só aceita o IP atual, o app para quando ele mudar, e é preciso atualizar em _Network Access_.
- **O webhook do GitHub não chega,** porque o app não está na internet. O mesmo vale para o Claude no navegador ou no celular.
- **O segundo HD guarda os backups.** Os dados ficam em dois lugares: no Atlas e nele. Se o HD parar, o app pode não ligar: apague
  `BACKUP_FOLDER` do `.env`, repita o passo 6, e as cópias passam para `C:\SecondBrain\backups`.
- **Bateria:** sempre na tomada, limitar a carga (60 a 80%) se o notebook permitir.

Ainda não testado no notebook. O GitHub testa a cada PR a atualização, a volta de uma versão quebrada e o backup do dia.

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

Daí em diante, cada merge na `main` publica a imagem que acabou de ser montada e testada (`deploy/heroku.sh`). Apagar a variável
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

## Guardião

Na janela dele, em Conexão, o endereço do servidor é `https://seu-dominio/api`, com `/api` no fim, e o do site, `https://seu-dominio`. A
credencial se cria em Configurações, Vigília.

## Voltar atrás

Use a etiqueta do commit anterior em `APP_IMAGE`. O banco não muda de lugar, então o app do computador também continua funcionando.
