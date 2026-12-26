# Colocar o app na nuvem

O app inteiro vira uma imagem Docker com **um processo só**: o Backend entrega o site pronto e a API em `/api`. Com isso o cookie da
sessão vale para os dois, não há CORS e o app cabe em 512 MB (medido: 120 a 190 MB com uma pessoa). O banco continua no MongoDB Atlas.
Redis não é necessário.

| Arquivo              | Para quê                                                                                                |
| -------------------- | ------------------------------------------------------------------------------------------------------- |
| `Dockerfile`         | Monta o site e o Backend. Já liga `AUTH_REQUIRED` e o modo produção                                     |
| `deploy/compose.yml` | Servidor próprio (Azure, Lightsail): o app e o Caddy, que cuida do HTTPS                                |
| `deploy/heroku.sh`   | Envia ao Heroku a imagem já testada. Roda no `build.yml`, desligado até existir a variável `HEROKU_APP` |
| `deploy/env.example` | As variáveis a preencher no servidor                                                                    |

A imagem é montada e testada no GitHub a cada PR (`build.yml`, trabalho `image`), com limite de 512 MB.

## Antes de publicar

- [ ] Trocar a senha do banco no Atlas.
- [ ] Rodar `npm run backup` no `Backend`.
- [ ] Criar a senha do app com `npm run auth:password` no `Backend`. Como o banco é o mesmo, ela já vale na nuvem.
- [ ] Avisos no celular: criar as chaves com `npm run push:keys` no `Backend` e copiar as três linhas `VAPID_` para o `.env` do servidor.
- [ ] No Atlas, com servidor próprio, liberar só o IP fixo dele e tirar o acesso de qualquer endereço (`0.0.0.0/0`). No Heroku não há IP
      fixo; ver o passo 4 dele.
- [ ] Não deixar o Backend do computador ligado junto com o da nuvem: os dois disparariam os mesmos lembretes.

## Servidor próprio (Azure ou Lightsail)

1. Servidor Linux com Docker, IP fixo e as portas 80 e 443 abertas. A 22 (SSH), só para o seu endereço.
2. Apontar o domínio para o IP (registro `A`).
3. Copiar a pasta `deploy/` para o servidor e `env.example` para `.env`, preenchido.
4. Levar a imagem. Montar no próprio servidor não cabe em 1 GB: monte em outro lugar e carregue com `docker load`, ou use um registro de
   imagens **privado**, com o nome em `APP_IMAGE`.
5. `docker compose up -d`. O Caddy busca o certificado sozinho.
6. Conferir `https://seu-dominio/api/health`: responde `{"status":"ok"}`.

## Heroku (escolhido em 26/12/2026)

Crédito de estudante do GitHub: US$ 13 por mês, por 24 meses. O app usa um dyno **Basic**, de US$ 7 por mês, sempre ligado. O Heroku pede
um cartão e cobra nele o que passar do crédito. No fim dos 24 meses, a cobrança passa para o cartão se o app continuar ligado.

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

Na janela dele, em Conexão, o endereço do servidor é `https://seu-dominio/api`, com `/api` no fim, e o do site, `https://seu-dominio`.
A credencial se cria em Configurações, Vigília.

## Voltar atrás

Guarde a imagem anterior com outro nome e troque `APP_IMAGE`. O banco não muda de lugar, então o app do computador também continua
funcionando.
