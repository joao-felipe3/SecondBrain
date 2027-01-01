# ADR-044: Avisos no app Android pelo Firebase

- **Status**: ✅ Aceito (28/12/2026): os avisos chegaram no Moto Edge 50 Pro
- **Contexto**: o WebView do Android não tem Web Push ([ADR-043](043-android-app.md)). Sem outro caminho, o app novo não avisa.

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
- Os botões do aviso são repetidos na parte nativa: quem mexer nos do `sw.js` mexe também em `Notices.java`. Concluir e adiar
  respondem direto ao servidor, com a chave de uso único; pausar e "Mais 10 min" abrem o app, onde o relógio vive.
- Quem usar o app e o navegador no mesmo celular recebe em dobro, até desligar um.

## Widget da tela inicial (Fase 17, item 31, 29/12/2026)

- O widget mostra o último aviso que pede resposta, com os mesmos botões da notificação. Ele reaproveita a chave de uso único
  do aviso: não há credencial nova, consulta ao servidor nem mudança no Backend.
- O aviso sai do widget quando é respondido ou depois de 12 h. Os botões do relógio somem depois de 30 min, o mesmo prazo do
  app.
- Sem aviso ao vivo, não há botão: o widget não controla um cronômetro que não pediu nada. A nota de esforço continua no app.
- Só na tela inicial: o Android do celular não põe widgets de apps na tela de bloqueio.
- **Visual:** um cenário do app, o foguinho animado (`ViewFlipper`) com a cara da situação e botões grossos. O título e os
  rótulos são desenhados em imagem com a Irish Grover (licença Apache 2.0, do repositório Google Fonts), porque o widget não
  aplica fonte própria nos textos.

O foguinho do widget tem dez cenas, animadas com o PixelLab a partir do sprite original: sem aviso, a hora do dia
escolhe entre espreguiçar, chá, leitura, marshmallow e sono; dois dias sem abrir o app o deixam quase apagando e
quatro o congelam (o aparelho guarda a hora do último uso, sem perguntar ao servidor); um aviso faz o foguinho acenar, um lembrete sem resposta há meia hora o deixa
preocupado, e o foco concluído vira festa. A troca acontece quando um aviso chega ou na atualização de meia em meia
hora do próprio Android.

**Nota de esforço (item 31).** Ao concluir pelo aviso, o app manda o cabeçalho `x-ask-effort`, e o servidor, pelas
mesmas regras da pergunta dentro do app, devolve uma chave de uso único que só serve para a nota (`POST
/reminders/effort`). O app cria então um segundo aviso, sem som e sem o nome da tarefa (o aparelho não sabe do modo
privado). A notificação leva três botões (3, 6 e 9 na escala de 1 a 10) e o widget, cinco (de 2 em 2).

## Visual das notificações (01/01/2027)

- **Fechado**, o aviso mostra o texto e o foguinho numa pose que combina com o assunto. **Aberto**, mostra uma cena do widget
  com o foguinho grande e o título na Irish Grover. A moldura, o cabeçalho e os botões continuam do Android
  (`DecoratedCustomViewStyle`).
- O celular escolhe a cor e a pose pela `tag` do aviso (`NoticeLook.java`). Um aviso novo no servidor aparece com a pose
  neutra até ganhar a sua ali.
- **O desenho não conta o que o texto esconde.** No modo privado, o servidor manda `data.plain`, e o aviso fica sem assunto e
  com a pose neutra. Os lembretes de relacionamentos e o das medidas são sempre assim.
- As poses são recortes das que o widget já usa. No navegador muda só o ícone, que é o foguinho.
