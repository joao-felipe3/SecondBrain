# Guardião do OS

Cliente desktop da Fase 13, em Tauri 2. Mora na bandeja do Windows, lê a janela ativa a cada segundo, compara com as
fontes de dopamina cadastradas na Torre de Vigia e manda as visitas ao backend. O app continua igual sem ele. As regras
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
- **Ao backend:** categoria, duração, horário e fuso. O nome do app ou o domínio da lista só com a opção ligada na Torre de Vigia.
- **Nunca:** título de janela, nem em arquivo nem na rede.
- Pausado, na bandeja ou no SecondBrain, ele nem consulta a janela ativa. A pausa feita no app chega em até 30 s.

## Como conta uma visita

- Menos de 3 s não conta. Sair e voltar em menos de 10 s é a mesma visita, sem somar o tempo fora.
- A cada 5 minutos sai uma parte com `continuation: true`: soma na cota, mas não é outra distração.
- Se o computador dormir, a visita termina na última leitura.
- Sem o backend, até 500 sinais esperam na fila.

## Limites de hoje

- Sites dependem da [extensão de navegador](../Extension/README.md), que por enquanto só existe para Chrome e Edge.
- Apps da Microsoft Store aparecem como `ApplicationFrameHost.exe`: use uma fonte de título.
- As regras são sincronizadas, mas ainda não agem no computador (Fatia 4).
- Não inicia junto com o Windows.
