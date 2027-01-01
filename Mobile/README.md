# App Android do SecondBrain

O app de casa dentro do Capacitor ([ADR-043](../Project/adr/043-android-app.md)).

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

Chegam pelo Firebase ([ADR-044](../Project/adr/044-android-notices.md)). Para isso, o APK precisa do
`android/app/google-services.json` do seu projeto (fora do git), e o servidor, da conta de serviço
([DEPLOY.md](../Project/DEPLOY.md#avisos-no-app-android)). Sem o arquivo, o APK monta, e o app diz que não recebe avisos.

Ative em **Configurações → Avisos → Avisar também com o app fechado**. Se o app do Chrome também estiver inscrito, o aviso
chega duas vezes: desligue lá.

## Mandar para a Descarga

- **De outro app:** Compartilhar → **Guardar na Descarga**, com um texto ou um link. Você continua onde estava.
- **Por voz:** segure o ícone do SecondBrain e toque em **Ditar**. O atalho pode ser arrastado para a tela inicial.
- **Dentro do app:** o microfone ao lado do campo da Descarga põe o texto no campo, para conferir antes.

Sem internet, o texto espera no celular e vai sozinho quando a conexão volta. Se o login tiver vencido, vai depois que você
entrar de novo no app.

## Guardião

Em **Configurações → Vigília → Guardião neste celular**: dê as duas permissões e ligue ([ADR-045](../Project/adr/045-guardian-on-android.md)).
Se ele parar depois de um tempo, tire o SecondBrain da economia de bateria.

Com o Guardião ligado, **Herói flutuante durante o foco** (ou o botão no aviso fixo dele) põe o herói sobre os outros
apps enquanto o foco corre, com o tempo embaixo. Arraste para mudar de lugar, ou até o × para escondê-lo até o próximo
foco. No fim, ele comemora e some. Quando a tela do Guardião abre no foco, ele aparece dentro dela: decepcionado, ou com
raiva na reincidência (a terceira tela do dia, ou a escalada).
