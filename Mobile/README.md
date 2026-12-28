# App Android do SecondBrain

O app de casa dentro do Capacitor ([ADR-042](../Project/adr/042-android-app.md)).

## Gerar o APK

Precisa de Node 24, JDK 21 (`JAVA_HOME`) e do SDK do Android (`ANDROID_HOME`).

```sh
npm ci
npm test
npm run apk
```

O arquivo sai em `android/app/build/outputs/apk/debug/app-debug.apk`.

## Instalar no celular

1. Copie o APK para o celular (cabo, ou um app de arquivos).
2. Abra o arquivo e permita instalar de fonte desconhecida.
3. Com o Tailscale ligado, abra o app e escreva o endereço do servidor.

## Avisos

Chegam pelo Firebase ([ADR-043](../Project/adr/043-android-notices.md)). Para isso, o APK precisa do
`android/app/google-services.json` do seu projeto (fora do git), e o servidor, da conta de serviço
([DEPLOY.md](../Project/DEPLOY.md#avisos-no-app-android)). Sem o arquivo, o APK monta, e o app diz que não recebe avisos.

Ative em **Configurações → Avisos → Avisar também com o app fechado**. Se o app do Chrome também estiver inscrito, o aviso
chega duas vezes: desligue lá.

Ainda não há os botões no aviso (concluir, adiar, pausar).
