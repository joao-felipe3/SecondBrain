# ADR-019: Guardião do OS amigável por padrão e Modo Carrasco só por opt-in (Fase 13)

- **Status**: ✅ Aceito
- **Data**: 2026-12-19
- **Domínio**: Cliente desktop, Backend e Frontend

## 1. Contexto

A Fase 13 traz o Guardião do OS: um agente de _implementation intentions_ que roda no computador e protege o foco
contra a dopamina digital (redes sociais, vídeo curto, jogos, notícias). A ideia original era um "guardião/mestre-carrasco"
capaz de **privar** o usuário dessa dopamina, e não só lembrá-lo da intenção.

Isso choca com uma linha que o projeto segue desde a Fase 9: manual-first, sem punição e "sem capataz". A ADR-018
registrou que as intervenções da Fase 11 nunca disparam `combo-breaker` automático e que o app não depende do
desktop/OS. Um bloqueador duro vai contra isso de propósito, então a escolha precisa estar escrita.

## 2. Decisão

1. **Dois modos, com o amigável como padrão.**
   - **Guardião (padrão):** lembra a intenção, pergunta e deixa passar. Bloqueio suave nas sessões de foco, sempre com
     "deixar passar" a 1 clique. Pausar e editar a whitelist não têm atrito. Cota diária de dopamina apenas
     informativa.
   - **Carrasco (opt-in):** bloqueio duro, atrito para sair e consequências no RPG. Só existe porque o usuário ligou.
2. **O Carrasco só liga por decisão consciente, e por tempo limitado.** Ativar pede confirmação explícita com um
   resumo do que muda e vale por uma janela definida (sessão, até um horário, dia inteiro), nunca por tempo
   indefinido. Pode ser agendado com antecedência como um "contrato de foco". Ele **nunca** se ativa sozinho, nem por
   sugestão da IA ou do RL (Fase 16).
3. **Sair é difícil, nunca impossível.**
   - Saída antecipada pede espera configurável (ex.: 10 min) + frase digitada, com limite de saídas por semana.
   - Uma whitelist fixa (ferramentas do sistema, chamadas, apps essenciais de trabalho) nunca é bloqueada.
   - Um botão de emergência encerra o modo na hora, sem espera, apenas registrando o motivo.
4. **Consequências no RPG são temporárias.** Cumprir o contrato rende bônus; bypass ou saída antecipada vira debuff
   temporário ou quebra de combo. Nunca há perda permanente de XP, itens ou progresso. A regra de penalidade única
   da Fase 9 continua valendo: uma mesma causa não penaliza duas vezes.
5. **Bloquear sem agredir o sistema.** Apps recebem o pedido normal de fechamento ou são minimizados, e os domínios
   são bloqueados pela extensão de navegador. Nada de injetar código nem matar processo à força, o que evita
   conflito com anticheats (ex.: Riot Vanguard) e outros softwares protegidos.
6. **Antiburla transparente, não invencível.** Encerrar o daemon, remover a extensão ou mexer no relógio durante uma
   janela ativa é detectado e registrado como quebra de contrato. O Guardião não tenta se tornar impossível de
   remover.
7. **Privacidade por padrão.** Logs ficam no computador. Ao backend vão só categoria, duração e horário, pelo
   endpoint de sinais da Fase 11 (`source: 'os-guardian'`). URL completa e título de janela só com opt-in explícito.
8. **Bem-estar acima do contrato.** Quando a Energia ou a Sanidade estiverem críticas (Fase 14), o app sugere voltar ao
   modo Guardião.

## 3. Drivers

- Respeitar a autonomia: endurecer as regras é escolha do usuário, nunca do app.
- Coerência com as Fases 9 e 11: o padrão continua gentil, e a punição continua temporária e única.
- Um _commitment device_ só funciona se custar algo sair dele, mas um bloqueio sem saída é perigoso (emergências,
  trabalho) e gera rejeição ao app.
- Compatibilidade com o computador do usuário, que roda anticheat em nível de kernel.

## 4. Detalhes de Aplicação

- As regras usam o schema `if_then_rules` da Fase 11 (`trigger`, `action`, `cooldownMinutes`, `enabled`), sem um
  segundo formato.
- Regras, cotas, contratos e histórico vivem no backend, para o Guardião Mobile da Fase 17 só sincronizar.
- O histórico do que o Guardião fez reaproveita os `intervention_logs` da Fase 11.
- O `combo-breaker` da Fase 10 só é disparado pelo Guardião quando uma distração quebra uma sessão de foco.

## 5. Onde no código

- `Desktop/`: cliente desktop em Tauri 2 (Rust em `Desktop/src-tauri/`, janela estática em `Desktop/ui/`). A leitura da
  janela ativa fica só em `foreground.rs`.
- `Backend/src/monitoring/`: fontes, cotas, regras, sinais e logs de intervenção.
- `Frontend/features/monitoring/`: aba "Guardião" da Torre de Vigília.
- `Extension/`: extensão de Chrome e Edge. Manda só o domínio da aba ativa ao cliente, em `127.0.0.1:47615`, e o cliente
  (`bridge.rs`) só aceita a origem dela.

## 6. Consequências

- **Positivas**: a ideia do carrasco cabe no projeto sem mudar o tom padrão; quem não quiser nunca vê bloqueio duro;
  a decisão fica rastreável quando alguém perguntar "por que o app não me deixa entrar?".
- **Trade-offs**: o Carrasco é contornável por quem quiser muito (desinstalar, outro aparelho). A escolha é registrar a
  quebra, não impedir. Bloqueio pedindo fechamento normal é mais fraco que matar o processo, em troca de segurança e
  compatibilidade.

## 7. Validação

- O Carrasco vem desligado numa instalação nova e não liga sem confirmação explícita.
- Toda janela do Carrasco tem fim definido, e o botão de emergência encerra na hora.
- Nenhuma consequência do Carrasco altera XP, itens ou progresso de forma permanente.
- Nenhum caminho de código mata processo à força ou injeta código em outro processo.
- Testes dos requisitos 12 a 19 da Fase 13 em `REQUISITOS.md`.

> **Validado em 28/12/2026:** cobertura automatizada dos itens 12 a 19 (Backend, Desktop Rust, Extensão e Frontend) e QA
> manual no Windows concluídos, incluindo partida ao vivo com Riot Vanguard (`vgk` + `vgc`) sem conflitos, bloqueio duro
> (minimizar e `WM_CLOSE`), lista fixa protegida, saída antecipada, escalada no dia, emergência e antiburla transparente.

## 8. ADRs Relacionadas

- [ADR-016](016-invisible-routine-anchors-and-shutdown.md) · [ADR-017](017-phase-10-rpg-combat-and-chronicles.md) ·
  [ADR-018](018-phase-11-assisted-monitoring-and-ema.md)
