# Guardião do OS

Cliente desktop da Fase 13, em Tauri 2. Mora na bandeja do Windows, lê a janela ativa a cada segundo, compara com as
fontes de dopamina cadastradas na Torre de Vigília e manda as visitas ao backend. O app continua igual sem ele. As regras
de produto estão na [ADR-019](../Project/adr/019-os-guardian-friendly-default-and-opt-in-executioner.md).

## Rodar

Precisa do [Rust](https://rustup.rs) e do Build Tools do Visual Studio (C++). Na pasta `Desktop/src-tauri`:

```bash
cargo test
cargo clippy --all-targets -- -D warnings
cargo build --release --features tauri/custom-protocol   # target/release/secondbrain-guardian.exe
```

Para testar sem tocar nos dados de uso, aponte `SECONDBRAIN_GUARDIAN_DIR` para outra pasta e grave nela um
`settings.json` com o endereço do backend de teste. Assim ele abre ao lado do Guardião de uso; para testar a extensão ao
mesmo tempo, mude a porta com `SECONDBRAIN_GUARDIAN_PORT` e numa cópia de `Extension/lib.js`.

## Herói no canto

Uma janela pequena, transparente e sempre na frente, com o herói animado e o tempo do cronômetro. Vem desligada; liga-se
na janela do Guardião, em "Herói no canto". Ele lê no foco, balança a cabeça diante de uma fonte coberta, fecha a janela
com um golpe em "voltar para a tarefa" e comemora o foco cumprido. Raiva e decepção são um segundo interruptor. Arrastar
muda o lugar, e ele não toma o foco do teclado. As folhas de sprites ficam em `ui/companion/`; o que provoca cada reação
está em `src/companion.rs`.

## Iniciar com o Windows

Desligado por padrão. A opção fica na janela do Guardião, grava em `HKCU\...\CurrentVersion\Run` e também pode ser desligada
no Gerenciador de Tarefas. O registro aponta para o `.exe` que estava aberto: se ele mudar de pasta, marque de novo.

## O que ele guarda e o que ele envia

- **No computador** (`%APPDATA%\br.secondbrain.guardian`): ajustes, última configuração, fila de envio e
  `guardian.log`, com horário, categoria, app ou domínio da lista e duração. Os vínculos das tarefas vêm na configuração.
- **A credencial do aparelho**, quando o servidor pede sessão, fica em `credential.bin`, cifrada pelo Windows (DPAPI) para este
  usuário. Nunca vai para os ajustes nem para o log.
- **Ao backend:** categoria, duração, horário e fuso. O nome do app ou o domínio da lista só com a opção ligada na Torre de Vigília.
- **Nunca:** título de janela, nem em arquivo nem na rede.
- Pausado, na bandeja ou no SecondBrain, ele nem consulta a janela ativa. A pausa feita no app chega em até 30 s.

## Credencial do aparelho (ADR-025)

Só com `AUTH_REQUIRED` ligado no servidor. A pessoa cria a credencial no SecondBrain, em Configurações, Vigília, e cola em Conexão,
na janela do Guardião. Ela abre só as rotas que o Guardião usa e pode ser cancelada no app.

- Se o servidor não a aceita mais (401), nada se perde: a fila espera, um cartão avisa uma vez, e a bandeja e a janela dizem que é
  preciso entrar de novo.
- Trocar o endereço do servidor descarta a credencial, para ela não ir para outro lugar.
- Sem HTTPS, só o próprio computador (`localhost`). Qualquer outro endereço é recusado antes de mandar algo.

## Captura rápida (Fase 17B)

Ctrl+Alt+D, ou "Anotar na Descarga" na bandeja, abre uma linha. Enter guarda e fecha; Esc fecha. O combinado está na
[ADR-040](../Project/adr/040-outside-keys.md).

- Usa a chave de captura, criada em Configurações, Vigília, "Acesso de fora do app", e colada na janela do Guardião. Não é a credencial do
  aparelho, e é pedida mesmo sem `AUTH_REQUIRED`.
- A chave (`capture-key.bin`) e o que espera envio (`capture-queue.bin`) ficam cifrados pelo Windows. Nada disso vai para o log.
- Só sai da fila o que o servidor aceitou. Tenta de novo a cada 30 s.
- Funciona com o Guardião pausado: não olha a janela ativa.
- Sem a chave, a tecla não é registrada.

## Como conta uma visita

- Menos de 3 s não conta. Sair e voltar em menos de 10 s é a mesma visita, sem somar o tempo fora.
- A cada 5 minutos sai uma parte com `continuation: true`: soma na cota, mas não é outra distração.
- Se o computador dormir, a visita termina na última leitura.
- Sem o backend, até 500 sinais esperam na fila.

## Trabalho nas tarefas (Fase 15A)

Só com a fonte "Guardião do computador" ligada em Configurações, Vigília. O backend manda os programas, pastas e sites
vinculados às tarefas abertas, e a comparação acontece aqui, em `work.rs`.

- **Vai ao backend** (`POST /progress/guardian/sessions`): tarefa, começo, fim e segundos de uso. Nem o programa, nem a pasta, nem
  o site, nem o título. Lá vira uma sugestão, que a pessoa confirma no "Encerrar o dia".
- **Pasta** é reconhecida pelo título da janela: o caminho inteiro ou o nome dela, como no VS Code. Não vale para navegador. Nomes de
  menos de 3 letras não contam. O diretório do processo não é lido: exigiria abrir a memória de outro programa (ADR-019).
- **Site** precisa da extensão. O vínculo mais específico vence; empate entre duas tarefas não conta para nenhuma.
- Sair por até 5 minutos continua o mesmo período, e o uso conta só o tempo na frente. Outra tarefa só toma o lugar depois de 1 minuto.
- Sem teclado nem mouse por 5 minutos, para de contar. Um vídeo longo assistido sem tocar em nada fica de fora.
- Com o cronômetro ligado, na sessão ou na pausa, nada é deduzido. Pausado, também não.
- Manda a cada 5 minutos de uso o período que cresceu, para o desligar do computador não perder o trabalho do dia.

## Documentos (Fase 15A)

Só com a fonte "Documentos" ligada. A cada 2 minutos, `documents.rs` olha a hora de gravação dos arquivos vinculados às tarefas abertas
e, no que mudou, conta as palavras.

- **Vai ao backend** (`POST /progress/guardian/writing`): tarefa, começo, fim e quantas palavras entraram. Nem o texto, nem o nome do
  arquivo. O texto também não é guardado aqui: `documents.json` tem o caminho, a contagem e o horário.
- Lê `.docx`, `.odt`, `.md`, `.txt`, `.tex`, `.org` e `.rst` de um disco deste computador, até 20 MB. Endereço da web e pasta de rede
  ficam de fora.
- A primeira olhada só guarda a contagem. Apagar não conta, e menos de 20 palavras é correção.
- O começo é estimado (20 palavras por minuto, de 5 a 30 minutos). Gravações com até 30 minutos entre si são a mesma sessão.
- O que foi escrito com o Guardião fechado entra quando ele abre. O que foi escrito na pausa, não.

## Tela da intenção

- Vale para regras "Se abrir uma fonte, mostrar a intenção" ou "bloqueio suave". A regra da categoria vence a geral.
- Aparece 3 s depois de a fonte abrir, uma vez por visita, e respeita o intervalo da regra mesmo reabrindo o Guardião.
- **Voltar para a tarefa:** minimiza o app. Num site, a extensão vai para a aba do SecondBrain e deixa a outra aberta.
- **5 minutos e volto:** pergunta de novo em 5 minutos, na mesma visita.
- **Deixar passar:** só volta a perguntar depois do intervalo da regra. Fechar no X ou não responder por 2 minutos também
  libera, mas fica registrado como dispensa.
- O tempo com a tela aberta não conta na visita. A escolha vai para `POST /monitoring/:userId/guardian/interventions`.

## Bloqueio suave

- Enquanto o cronômetro do SecondBrain roda, a tela da intenção cobre as fontes das listas. Nas pausas, também os sites da
  Pausa Limpa. Cada parte se desliga na Torre de Vigília, em "Quando ele age".
- Num app, a janela ocupa a tela toda. Num site, a [extensão](../Extension/README.md) troca a página da aba.
- **Deixar passar** libera aquela fonte até o fim da sessão. **5 minutos e volto** libera por 5 minutos.
- Vale em qualquer horário, porque foi a pessoa que começou a sessão, e não precisa de regra. A frase é a da regra da
  categoria, se houver, ou o nome da tarefa.
- O app avisa o começo e o fim por `POST /monitoring/:userId/guardian/focus`. O aviso tem hora para acabar, então fechar a
  aba no meio não deixa um bloqueio esquecido.

## Contrato de foco

- A pessoa faz o contrato na Torre de Vigília, em "Contrato de foco". Aqui, ele chega na sincronização, já com o próximo
  agendado, então começa e termina na hora mesmo sem rede.
- Enquanto vale, o contrato aplica **bloqueio duro** nas categorias dele em qualquer horário, sem "deixar passar" nem
  "5 minutos e volto". Ao voltar para o foco, apps da lista são minimizados ou recebem o pedido normal de fechamento
  (`WM_CLOSE`, conforme escolhido no contrato) — nunca `TerminateProcess` nem injeção de código —, e domínios ficam
  bloqueados na extensão.
- As fontes das categorias dele e a whitelist da pessoa ficam congeladas: mudanças feitas com ele valendo só valem no fim.
  Quem congela é o backend, na sincronização; a cota continua a atual.
- A lista fixa (ferramentas do Windows, chamadas e trabalho essencial) vem do backend e nunca é coberta pelo contrato.
- **Emergência** encerra na hora, pela bandeja, pela janela, pela tela da intenção ou pela página da extensão. Vale sem rede
  e depois de reabrir; o backend fica sabendo quando a fila sair. Apertada no app, chega aqui em até 10 s.
- **Quebras**, só registradas em `POST /monitoring/:userId/guardian/contract-events`, sem impedir nem encerrar nada:
  - Guardião fechado por 1 minuto ou mais com o Windows aberto, percebido ao reabrir, ou "Sair" no menu, na hora. Desligar,
    reiniciar, trocar de usuário ou dormir não conta;
  - extensão sem dar sinal por 2 minutos com o navegador na frente, se ela já respondeu neste contrato;
  - relógio mudado em mais de 2 minutos;
  - pausa, aqui ou no app, por 1 minuto ou mais.
- O que precisa sobreviver a um fechamento fica em `contract.json`.

## Escalada no dia

- Opcional (opt-in na Torre de Vigília, em "Escalada no dia"): reincidências no mesmo dia endurecem a próxima intervenção
  daquela categoria (`aviso → bloqueio suave → bloqueio duro`).
- O nível volta ao padrão automaticamente na virada do dia local. O estado local que sobrevive a reinícios fica em
  `escalation.json`.
- Quando atinge o bloqueio duro, a tela e a extensão removem "deixar passar" e "5 minutos e volto", mantendo a saída de
  **emergência** (bandeja, tela da intenção, extensão ou Torre de Vigília), que libera a escalada pelo resto do dia.

## Trava das fontes (extensão da Fase 6)

O combinado está na [ADR-027](../Project/adr/027-source-lock-opened-by-rewards.md), e a ordem do que ganha do quê, em `lock.rs`.

- As fontes das recompensas ficam cobertas do acordar até o encerramento do dia, na hora em que aparecem, sem "deixar passar"
  nem "5 minutos e volto". Fechar a tela ou não responder também é voltar: o app é minimizado, nunca fechado à força.
- **Passe:** começa na Taverna, nesta tela ou na página da extensão, e precisa de rede. Correndo, abre só as fontes dele, e um
  cartão avisa 5 minutos antes do fim. O que se faz no app chega em até 10 s com a tela da trava aberta, e em até 30 s sem ela.
- **Foco e contrato** seguram o passe. A pausa do cronômetro, não.
- **Emergência:** abre tudo até o fim do dia, pela bandeja, pela tela ou pela página da extensão, sem rede e mesmo depois de
  reabrir (`lock.json`). Encerra junto o contrato que estiver valendo.
- A lista fixa nunca é trancada. A whitelist da pessoa não vale contra uma fonte que ela mesma trancou.
- **Pausar abre as fontes**, porque pausado ele não olha a janela. O menu avisa, e o app fica sabendo.
- Nada disso conta como escolha no histórico: ao backend só vão os passes e as emergências.

## Cota do dia

- O contador soma o que o backend já tem, a fila e a visita aberta. Aparece na janela, na dica da bandeja e na Torre de Vigília.
- Perto do limite, um cartão no canto da tela avisa por 12 s, sem tomar o foco. O ponto é 80% ou o da regra de cota da
  pessoa, e o texto também é o dela, se houver.
- Quem decide o aviso é o backend, na resposta do sinal. Ao passar do ponto, a visita aberta sai na hora, sem esperar os
  5 minutos.
- Só informa. Fora do horário, conta em silêncio; sem conexão, o aviso daquela passagem se perde.

## Relatório e histórico

Ficam na visão "Foco" da Evolução: os últimos 7 dias, uma sugestão de regra no máximo e cada coisa que o Guardião
fez, com o motivo. É tudo conta local do backend, sem IA.

## Pausa e silêncio

- **Pausa:** pela bandeja, pela janela ou na Torre de Vigília. "Por 1 hora" volta sozinha.
- **Silêncio:** fora do horário o tempo continua contando, mas a tela da intenção e os avisos não aparecem. O padrão são os
  blocos de trabalho e aula da rotina; sem eles, o dia todo menos o sono. Também dá para escolher um horário ou "a
  qualquer hora".
- O backend manda as janelas prontas, de ontem a amanhã. Sem conexão por mais que isso, o Guardião fica em silêncio.

## Limites de hoje

- Sites dependem da [extensão de navegador](../Extension/README.md), que por enquanto só existe para Chrome e Edge.
- Apps da Microsoft Store aparecem como `ApplicationFrameHost.exe`: use uma fonte de título.
- Os outros tipos de aviso das regras de fonte (lembrete, sprint) continuam aparecendo só no app.
