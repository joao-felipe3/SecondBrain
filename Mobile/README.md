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

**Os avisos ainda não chegam por este app.** Deixe instalado também o app do Chrome, que é quem avisa.
