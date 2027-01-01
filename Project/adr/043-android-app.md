# ADR-043: O app Android é o app de casa dentro do Capacitor

- **Status**: ✅ Aceito (28/12/2026): instalado e conferido no Moto Edge 50 Pro (entrar, barra de cima, voltar e continuar logado)
- **Domínio**: Mobile

## Contexto

O item 17 da Fase 17 pede um app nativo, avaliando Tauri 2 e Capacitor. O iPhone ficou de fora em 28/12/2026. O que só um app faz é o
que vem depois: o Guardião no celular (18), o Health Connect (22 a 29) e o widget (31). O servidor é o computador de casa, alcançado só
pelos aparelhos da pessoa, e o repositório é público.

## Decisão

**Capacitor**, em `Mobile/`, só para Android.

- O Health Connect tem plugin oficial no Capacitor; no Tauri seria escrito à mão.
- O Guardião precisa de serviços do Android em Kotlin nos dois casos. As regras em Rust do Guardião do computador não chegam a esses
  serviços sem uma ponte própria.

### O app abre o servidor de casa

O APK não leva o Frontend. Ele tem uma tela só (`Mobile/www`), que pede o endereço na primeira vez, guarda no aparelho e abre o app de lá.
Assim o app muda junto com o servidor, sem instalar outro APK, e o login continua sendo o mesmo cookie.

- Só `https` num endereço `.ts.net`. O endereço não está no código nem no APK: o `ServerAddressPlugin` o guarda no aparelho e libera
  **só ele** (`allowNavigation`) quando a tela é criada, e a ponte nativa vale só para essa página. Um curinga não serve: `*.ts.net` não
  cobre nomes com quatro partes, e o WebView recusa `*.*.ts.net` na regra da ponte.
- `allowBackup="false"`: o login não vai para o backup do Android.
- Antes de abrir, a tela pergunta ao servidor se ele está no ar **pela parte nativa** (`CapacitorHttp`). O `fetch` da página é barrado pelo
  `Cross-Origin-Resource-Policy: same-site` do servidor, que continua como está (achado no primeiro teste no aparelho, 28/12/2026).
- A documentação do Capacitor recomenda levar o site dentro do app. Aqui isso pediria CORS, outro tipo de sessão e um APK a cada mudança.
  Fica registrado o risco: uma versão futura do Capacitor pode mudar como trata páginas de fora.

### Avisos

O Web Push **não existe** no WebView do Android. Até os avisos nativos, quem avisa continua sendo o app instalado pelo Chrome.

### Entrada na Descarga (01/01/2027)

O item 13 da Fase 17B pedia uma chave que só cria itens na Caixa, como a do atalho do Windows
([ADR-040](040-outside-keys.md)). No app Android ela não é usada: o app já tem a sessão da pessoa, e uma chave a mais
seria outra coisa para criar, colar e renovar.

- `CaptureActivity` recebe o "Compartilhar" e o atalho "Ditar". Não tem tela: grava na fila do aparelho, avisa e devolve a pessoa ao
  que ela fazia.
- `CaptureSender` (um `JobService`) envia com o cookie do app, só para o servidor guardado e sem seguir redirecionamento. O Android
  espera a internet e tenta de novo. O `clientId` não deixa o mesmo texto entrar duas vezes.
- Nada sai da fila sem o servidor aceitar. Com a sessão vencida, o envio espera a pessoa entrar.
- Quem ouve o ditado é o serviço de voz do Android, que costuma ser o do Google. O app não pede o microfone e recebe só o texto.
- A Descarga passou de 500 para 2.000 caracteres, para caber um trecho. O número se repete em `CaptureRules.java`.

## Onde no código

- `Mobile/www/`: a tela do endereço (`address.js` tem a regra, testada em `Mobile/address.test.js`).
- `Mobile/capacitor.config.json` e `Mobile/android/` (`MainActivity`, `ServerAddressPlugin`).
- `.github/workflows/android.yml`: testa e gera o APK de depuração.

## Consequências

- Gerar o APK precisa de Node 24, JDK 21 e do SDK do Android 37, mais novos que os do resto do repositório.
- O APK de depuração serve para instalar à mão. A assinatura definitiva e a distribuição são o item 20.
- Trocar a chave de depuração (outro computador, ou o CI) obriga a desinstalar antes de instalar a versão nova.

## Alternativas

- **Tauri 2 mobile**: mesma linguagem do Guardião do computador, sem plugin de Health Connect.
- **TWA (o Chrome em tela cheia)**: manteria o Web Push, mas não dá lugar a código nativo, e a verificação pede um endereço público.

## Validação

- `npm test` em `Mobile/` e o APK gerado no CI.
- No aparelho: instalar, escrever o endereço, entrar, usar o voltar e reabrir sem pedir o endereço de novo.
