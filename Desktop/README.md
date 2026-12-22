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
`settings.json` com o endereço do backend de teste.

## O que ele guarda e o que ele envia

- **No computador** (`%APPDATA%\br.secondbrain.guardian`): ajustes, última configuração, fila de envio e
  `guardian.log`, com horário, categoria, app ou domínio da lista e duração.
- **Ao backend:** categoria, duração, horário e fuso. O nome do app ou o domínio da lista só com a opção ligada na Torre de Vigília.
- **Nunca:** título de janela, nem em arquivo nem na rede.
- Pausado, na bandeja ou no SecondBrain, ele nem consulta a janela ativa. A pausa feita no app chega em até 30 s.

## Como conta uma visita

- Menos de 3 s não conta. Sair e voltar em menos de 10 s é a mesma visita, sem somar o tempo fora.
- A cada 5 minutos sai uma parte com `continuation: true`: soma na cota, mas não é outra distração.
- Se o computador dormir, a visita termina na última leitura.
- Sem o backend, até 500 sinais esperam na fila.

## Tela da intenção

- Vale para regras "Se abrir uma fonte, mostrar a intenção" ou "bloqueio suave". A regra da categoria vence a geral.
- Aparece 3 s depois de a fonte abrir, uma vez por visita, e respeita o intervalo da regra mesmo reabrindo o Guardião.
- **Voltar para a tarefa:** minimiza o app. Num site, a extensão vai para a aba do SecondBrain e deixa a outra aberta.
- **5 minutos e volto:** pergunta de novo em 5 minutos, na mesma visita.
- **Deixar passar:** só volta a perguntar depois do intervalo da regra. Fechar no X ou não responder por 2 minutos também
  libera, mas fica registrado como dispensa.
- O tempo com a tela aberta não conta na visita. A escolha vai para `POST /monitoring/:userId/guardian/interventions`.

## Pausa e silêncio

- **Pausa:** pela bandeja, pela janela ou na aba Guardião da Torre de Vigília. "Por 1 hora" volta sozinha.
- **Silêncio:** fora do horário o tempo continua contando, mas a tela da intenção e os avisos não aparecem. O padrão são os
  blocos de trabalho e aula da rotina; sem eles, o dia todo menos o sono. Também dá para escolher um horário ou "a
  qualquer hora".
- O backend manda as janelas prontas, de ontem a amanhã. Sem conexão por mais que isso, o Guardião fica em silêncio.

## Limites de hoje

- Sites dependem da [extensão de navegador](../Extension/README.md), que por enquanto só existe para Chrome e Edge.
- Apps da Microsoft Store aparecem como `ApplicationFrameHost.exe`: use uma fonte de título.
- Regras de cota e os outros tipos de aviso continuam aparecendo só no app.
- Não inicia junto com o Windows.
