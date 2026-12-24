# Colocar o app na nuvem

O app inteiro vira uma imagem Docker com **um processo só**: o Backend entrega o site pronto e a API em `/api`. Com isso o cookie da
sessão vale para os dois, não há CORS e o app cabe em 512 MB (medido: 120 a 190 MB com uma pessoa). O banco continua no MongoDB Atlas.
Redis não é necessário.

| Arquivo              | Para quê                                                                 |
| -------------------- | ------------------------------------------------------------------------ |
| `Dockerfile`         | Monta o site e o Backend. Já liga `AUTH_REQUIRED` e o modo produção      |
| `deploy/compose.yml` | Servidor próprio (Azure, Lightsail): o app e o Caddy, que cuida do HTTPS |
| `deploy/env.example` | As variáveis a preencher no servidor                                     |

A imagem é montada e testada no GitHub a cada PR (`build.yml`, trabalho `image`), com limite de 512 MB.

## Antes de publicar

- [ ] Trocar a senha do banco no Atlas.
- [ ] Rodar `npm run backup` no `Backend`.
- [ ] Criar a senha do app com `npm run auth:password` no `Backend`. Como o banco é o mesmo, ela já vale na nuvem.
- [ ] Avisos no celular: criar as chaves com `npm run push:keys` no `Backend` e copiar as três linhas `VAPID_` para o `.env` do servidor.
- [ ] No Atlas, liberar o IP fixo do servidor e tirar o acesso de qualquer endereço (`0.0.0.0/0`), se existir.
- [ ] Não deixar o Backend do computador ligado junto com o da nuvem: os dois disparariam os mesmos lembretes.

## Servidor próprio (Azure ou Lightsail)

1. Servidor Linux com Docker, IP fixo e as portas 80 e 443 abertas. A 22 (SSH), só para o seu endereço.
2. Apontar o domínio para o IP (registro `A`).
3. Copiar a pasta `deploy/` para o servidor e `env.example` para `.env`, preenchido.
4. Levar a imagem. Montar no próprio servidor não cabe em 1 GB: monte em outro lugar e carregue com `docker load`, ou use um registro de
   imagens **privado**, com o nome em `APP_IMAGE`.
5. `docker compose up -d`. O Caddy busca o certificado sozinho.
6. Conferir `https://seu-dominio/api/health`: responde `{"status":"ok"}`.

## Heroku

Sem o Caddy: a plataforma já dá o HTTPS e a porta. Definir `TRUST_PROXY_HOPS=1`, `CORS_ORIGINS=https://seu-endereco` e as variáveis do
`env.example`, menos `SITE_ADDRESS`. Ainda não testado lá.

## Guardião

Na janela dele, em Conexão, o endereço do servidor é `https://seu-dominio/api`, com `/api` no fim, e o do site, `https://seu-dominio`.
A credencial se cria em Configurações, Vigília.

## Voltar atrás

Guarde a imagem anterior com outro nome e troque `APP_IMAGE`. O banco não muda de lugar, então o app do computador também continua
funcionando.
