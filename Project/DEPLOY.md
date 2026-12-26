# Colocar o app na nuvem

O app inteiro vira uma imagem Docker com **um processo só**: o Backend entrega o site pronto e a API em `/api`. Com isso o cookie da sessão
vale para os dois, não há CORS e o app cabe em 512 MB (medido: 120 a 190 MB com uma pessoa). O banco continua no MongoDB Atlas. Redis não é
necessário.

| Arquivo                      | Para quê                                                                                                |
| ---------------------------- | ------------------------------------------------------------------------------------------------------- |
| `Dockerfile`                 | Monta o site e o Backend. Já liga `AUTH_REQUIRED` e o modo produção                                     |
| `deploy/compose.yml`         | Servidor próprio (Azure, Lightsail): o app e o Caddy, que cuida do HTTPS                                |
| `deploy/lightsail-launch.sh` | Prepara o servidor do Lightsail sozinho: Docker, folga de memória e os arquivos desta pasta             |
| `deploy/heroku.sh`           | Envia ao Heroku a imagem já testada. Roda no `build.yml`, desligado até existir a variável `HEROKU_APP` |
| `deploy/env.example`         | As variáveis a preencher no servidor                                                                    |
| `deploy/notebook/`           | Em casa, num notebook com Windows: Docker no Ubuntu (WSL) e Tailscale                                   |

A imagem é montada e testada no GitHub a cada PR (`build.yml`, trabalho `image`), com limite de 512 MB e também atrás do Caddy, como no
servidor. Na `main`, ela fica guardada em `ghcr.io/joao-felipe3/secondbrain`, com as etiquetas `latest` e o número do commit.

## Antes de publicar

- [ ] Trocar a senha do banco no Atlas.
- [ ] Rodar `npm run backup` no `Backend`.
- [ ] Criar a senha do app com `npm run auth:password` no `Backend`. Como o banco é o mesmo, ela já vale na nuvem.
- [ ] Avisos no celular: criar as chaves com `npm run push:keys` no `Backend` e copiar as três linhas `VAPID_` para o `.env` do servidor.
- [ ] No Atlas, com servidor próprio, liberar só o IP fixo dele e tirar o acesso de qualquer endereço (`0.0.0.0/0`). No Heroku não há IP
      fixo; ver o passo 4 dele.
- [ ] Não deixar o Backend do computador ligado junto com o da nuvem: os dois disparariam os mesmos lembretes.

## Notebook em casa (escolhido em 26/12/2026)

Um notebook sem uso, com Windows, fica na tomada e roda o app no Docker do Ubuntu (WSL). O Tailscale dá um endereço com HTTPS que só os
aparelhos da mesma conta alcançam: não precisa de domínio nem de abrir portas no roteador. Sem Docker Desktop, que gasta mais memória e só
abre depois que alguém entra no Windows. Se a luz ou a internet de casa cair, o app sai do ar; os dados continuam no Atlas.

### Preparar (uma vez)

1. **Docker** no Ubuntu do WSL, pelo [repositório oficial](https://docs.docker.com/engine/install/ubuntu/), com o `systemd` ligado em
   `/etc/wsl.conf`.
2. **Variáveis.** Na raiz do repositório, `node deploy/notebook/copy-env.mjs` leva do `Backend/.env` ao Ubuntu só o que o app precisa.
   Repita quando mudar uma senha ou chave.
3. **App.** Copiar `deploy/notebook/compose.yml` para `/opt/secondbrain/` no Ubuntu e, nessa pasta, `docker compose up -d`. Ele responde em
   <http://localhost:3100>, só neste computador.
4. **Ligar com o Windows.** Num PowerShell **de administrador**, na raiz do repositório: `.\deploy\notebook\start-with-windows.ps1`. O Windows
   desliga o Ubuntu em menos de um minuto sem uso; esta tarefa o liga na partida, sem ninguém entrar na conta, e o mantém ligado.
5. **Energia.** Na tomada, nunca suspender, e "Nada a fazer" ao fechar a tampa. Limitar a carga da bateria a uns 80%.
6. **Tailscale.** Instalar no notebook e nos outros aparelhos, com a mesma conta. No notebook, `tailscale set --unattended=true`: sem isso ele
   só conecta depois que alguém entra no Windows. No painel do Tailscale, dar ao notebook um nome neutro (o nome vai para o registro público
   de certificados), usar "Disable Key Expiry" nele, porque a chave vence em 180 dias, e ligar o HTTPS na página DNS. Depois,
   `tailscale serve --bg 3100` mostra o endereço `https://…ts.net`. Pôr esse endereço em `/opt/secondbrain/.env`, como `SITE_ORIGINS=https://…ts.net,http://localhost:3100`, e repetir
   `docker compose up -d`.
7. **Conferir** `https://…ts.net/api/health` de outro aparelho, e de novo depois de reiniciar o notebook sem entrar na conta.

### Dia a dia

Os comandos rodam no PowerShell do notebook:

- **Atualizar** depois de um merge na `main`:
  `wsl -d Ubuntu-22.04 -u root --cd /opt/secondbrain --exec sh -c "docker compose pull && docker compose up -d && docker image prune -af"`.
- **Ver os registros:** `wsl -d Ubuntu-22.04 -u root --exec docker logs --tail 100 secondbrain-app-1`.
- **Desligar:** `wsl -d Ubuntu-22.04 -u root --cd /opt/secondbrain --exec docker compose down`. O mesmo com `up -d` liga de novo.
- **Voltar atrás:** pôr `APP_IMAGE=ghcr.io/joao-felipe3/secondbrain:<número do commit>` em `/opt/secondbrain/.env` e repetir o `up -d`.

O Windows 10 não recebe mais atualizações de segurança gratuitas: use o notebook só como servidor e não abra o app para a internet toda.

Testado: o app liga, exige a senha e volta sozinho quando o Ubuntu reinicia. Falta testar o reinício do Windows e o Tailscale.

## Lightsail (plano reserva)

O Lightsail é um computador alugado, sempre ligado, com preço fixo por mês. Começar pelo plano de **US$ 5** (512 MB de memória, 20 GB de
disco, IPv4), em **São Paulo**, e medir. O valor é por hora de existência: **parado também cobra**; só apagar a instância encerra a conta.

### Preparar (uma vez, com a pessoa)

1. **Aviso de gasto.** Em _Billing and Cost Management → Budgets_, criar um orçamento mensal de US$ 10 com aviso por e-mail.
2. **Imagem.** Depois do primeiro build na `main`, abrir o pacote `secondbrain` no perfil do GitHub e, em _Package settings_, deixá-lo
   público: ele só tem o que já está neste repositório, sem senhas. Assim o servidor baixa sem precisar de chave.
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
