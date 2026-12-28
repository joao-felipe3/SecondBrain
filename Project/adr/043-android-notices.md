# ADR-043: Avisos no app Android pelo Firebase

- **Status**: 🟡 Proposto (28/12/2026), até um aviso chegar no aparelho
- **Contexto**: o WebView do Android não tem Web Push ([ADR-042](042-android-app.md)). Sem outro caminho, o app novo não avisa.

## Decisão

- **Firebase Cloud Messaging**, o único jeito de acordar o celular com o app fechado sem deixar um serviço sempre ligado. A
  alternativa, o app agendar os lembretes no próprio celular, não avisaria do que foi criado em outro aparelho.
- **O conteúdo vai cifrado** (AES-256-GCM). A chave nasce no celular e vai para o servidor na inscrição; o Google vê só o
  endereço do aparelho, o tamanho e a hora.
- A inscrição do app usa a mesma coleção do navegador, com `fcm:` no começo do endereço. Silêncio, ausência, modo privado,
  teste e "não avisar o aparelho que já mostrou" valem igual, sem código próprio.
- O servidor fala direto com a API do Firebase (sem `firebase-admin`), com a conta de serviço em `FCM_SERVICE_ACCOUNT`.
- O `google-services.json` e a conta de serviço ficam fora do git.

## Consequências

- Quem roda o projeto precisa de um Firebase próprio para os avisos do app; o navegador continua sem isso.
- O APK montado pelo CI não recebe avisos, por não ter o `google-services.json`.
- Faltam os botões no aviso (concluir, adiar, pausar), que no navegador são do service worker.
- Quem usar o app e o navegador no mesmo celular recebe em dobro, até desligar um.
