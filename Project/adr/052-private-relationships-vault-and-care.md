# ADR-052: Quarto Privado, Diário Trancado e Relacionamentos (Fase 20)

- **Status:** Aceita (planejamento aprovado em 30/12/2026)
- **Data:** 30/12/2026
- **Fase:** Fase 20 — Relacionamentos (46 itens)

## 1. Contexto

A Fase 20 fecha o roadmap do SecondBrain em Athenodora abrindo o **Quarto & Diário Trancado** dentro da **Casa do Herói** (`/home/room`). Seu objetivo é ajudar o dono do app a **lembrar e agir** com quem importa — sobretudo o par, além de família e amigos — sem jamais medir a relação, pontuar carinho ou falar no lugar de ninguém.

As premissas éticas e de privacidade são estruturais (não cosméticas):

1. **Uso estritamente individual:** não há conta convidada, compartilhamento nem sincronização com outra pessoa.
2. **Critério do diário:** o sistema é projetado em torno da pergunta _"eu ficaria tranquilo se ela lesse?"_ — sem listas de defeitos, placares de brigas, contadores de atraso ou rastreamento.
3. **Fora do jogo (Item 44):** zero XP, zero moedas, zero sequência, zero HP, zero evento para `GamificationModule`.
4. **Fora da IA e da busca geral por padrão (Item 42):** nenhum dado entra em `MemoryModule`, chat de projetos, busca global, logs ou embeddings. A única saída controlada é a pesquisa sob pedido com prévia mínima editável (Itens 36–39).
5. **Privacidade antes do primeiro registro real:** os Itens 40 a 46 e o cuidado de segurança do Item 33 nascem já na Fatia 1.

## 2. Decisões Arquiteturais

### 2.1 Lugar na Cidade e Modo "Pausar"

- O **Quarto & Diário** mora dentro da **Casa do Herói** (`/home/room`), acessível pela pílula de ala em `HeroHouseView.vue` (ao lado da Cozinha) e pelo mapa da Cidade (`/city`, atualizando o hint da Casa do Herói).
- **Modo Pausar (Item 45):** esconde a entrada da ala na Casa do Herói e silencia todos os lembretes da Fase 20 sem apagar nenhum dado. Reativável pelas Configurações quando a pessoa quiser.

### 2.2 Criptografia em Repouso e Desbloqueio do Diário Trancado (Item 40)

Usamos **cifragem por envelope (`AES-256-GCM`)** em `Backend/src/relationships/vault-crypto.util.ts` (mesma pilha criptográfica nativa do `node:crypto` já usada em `Backend/src/backup/backup-file.ts`):

- Na criação do Diário Trancado, o servidor gera uma chave de dados aleatória de 256 bits (**DEK**).
- A **DEK** é cifrada com `AES-256-GCM` em dois envelopes independentes armazenados em `relationship_vaults`:
  1. **Envelope principal:** chave derivada da senha/PIN do Diário via `scrypt` (`N=2^16, r=8, p=1`, sal aleatório por cofre).
  2. **Envelope de recuperação:** chave derivada de um **código de recuperação único** (`XXXX-XXXX-XXXX-XXXX`, 128 bits de entropia), exibido **uma única vez** na criação e nunca salvo em texto plano.
- **Biometria opcional (WebAuthn):** o usuário pode cadastrar uma credencial WebAuthn de plataforma (Windows Hello / Android Biometrics) para desbloqueio rápido sem redigitar o PIN toda vez.
- **Sessão de desbloqueio em memória:** ao desbloquear, o backend mantém a DEK em cache de memória efêmero indexado por um token opaco de curta duração enviado via header `X-Vault-Token`, com **bloqueio automático** após inatividade (padrão `10 min`, configurável) e bloqueio imediato no frontend ao trocar de aba (`visibilitychange`), bloquear manualmente ou reiniciar o servidor. A DEK nunca toca disco nem logs.
- **Cifragem por registro:** cada documento sensível guarda `encryptedPayload` (`{ v, iv, tag, data }`) cifrado com a DEK. Apenas metadados estritamente técnicos e não identificáveis ficam fora do envelope (`_id`, `userId`, `personId`, `kind`, `remindAt`, `status`, `createdAt`, `updatedAt`).

### 2.3 Isolamento de Exportação, Reset, Rotina, Guardião e Avisos (Itens 25, 26, 41, 45, 46)

- **`data-export.catalog.ts`:** todas as coleções da Fase 20 entram em `NOT_EXPORTED` com justificativa explícita (_"diário trancado da Fase 20: exportação própria dentro do quarto destrancado"_), evitando que o "Exportar tudo" fora do cofre vaze conteúdo privado em texto aberto. Dentro do quarto destrancado, há exportação completa (global ou por pessoa, inclusive fotos) e exclusão total por pessoa (Item 45).
- **`data-reset.catalog.ts`:** grupo dedicado `relacionamentos` para limpeza consciente no "Recomeçar do zero", separado de tarefas/jogo/cozinha.
- **Rotina Invisível (Itens 13, 25, 46):** blocos de Tempo Protegido e Ajuda Discreta usam `CommitmentsService.create` sempre com o título genérico **`"Reservado"`**, sem nome nem motivo.
- **Guardião e avisos de trabalho (Item 26):** `RelationshipsModule` expõe apenas uma consulta booleana read-only (`isInProtectedWindow(userId, now) -> { active, until }`) para que o Guardião **cubra** os sites e apps de distração (Desktop, extensão e Android, com "Este horário está reservado" e saída por alguns minutos) e os avisos do app esperem a janela acabar, sem saber quem nem por quê. O fim de um foco ou de uma pausa que a pessoa iniciou chega mesmo assim. A janela inclui a ida e a volta.
- **Notificações discretas (Item 41):** qualquer aviso disparado para celular/relógio usa texto neutro (`"Você tem um lembrete"`), sem nome nem conteúdo. Como o servidor não lê o conteúdo com o cofre trancado, cada registro guarda em claro só os dias em que avisa (`remindDays`, até cinco anos para datas anuais). Cada lembrete avisa uma vez, com até três dias de tolerância se o celular não recebeu. Desligar o aviso cala o celular; dentro do app ele continua.

### 2.4 Cuidado de Segurança desde a Fatia 1 (Item 33)

- Função pura local `detectSafetyConcern(text)` aplicada a toda entrada de texto livre (notas, fios, diário, "Meu lado", reflexões).
- Ao detectar sinais de medo, ameaça, controle, coerção ou violência, o app **nunca** sugere "agradar mais" nem aciona ninguém por conta própria: exibe de forma discreta e privada canais verificados de acolhimento e ajuda (Ligue 180, Disque 100, CVV 188, 190).

### 2.5 Limites Estritos da IA (Itens 36–39)

- Tudo funciona 100% com a IA desligada; resultados da IA são sempre marcados como **sugestão**, nunca como gosto confirmado.
- A única rota de IA (`relationships.research-suggestions`, registrada em `prompt-catalog.ts`) exige confirmação de uma **prévia editável** contendo apenas critérios mínimos (ex.: `"gosta de peônias, até R$ 150, sábado à tarde"`), removendo automaticamente nomes, contatos, saúde, brigas e "Meu lado".
- Filtro determinístico (`detectForbiddenAiIntent`) barra pedidos de julgar brigas, dizer quem tem razão, avaliar a relação ou redigir mensagens/cartas/desculpas — devolvendo perguntas prontas para reflexão, sem chamar modelo de IA.

## 3. Plano em 6 Fatias Verticais (46/46 itens)

|    Fatia    | Escopo principal                                                                                                                                                                                                | Itens                             |
| :---------: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| **Fatia 1** | Diário Trancado (AES-256-GCM, código de recuperação, WebAuthn opcional, auto-bloqueio, Pausar), Privacidade/Isolamento, Segurança (Item 33), Mapa do Par, Captura 5s (texto/voz) e Fios Abertos + Boas Notícias | 1–12, 33 (base), 40–46 (19 itens) |
| **Fatia 2** | Cuidado no dia a dia (Ajuda discreta + anotação de Gratidão específica), Datas importantes (avisos escalonados discretos) e Presentes ("Ela pediu", experiência, prazos, histórico, mimo fora de data)          | 13–21 (9 itens)                   |
| **Fatia 3** | Banco de encontros, "Algo novo juntos", sugestão por dia/orçamento/Energia (Fase 14), Tempo protegido (`"Reservado"`), silêncio do Guardião/avisos de trabalho e aviso antes de faltar tempo                    | 22–27 (6 itens)                   |
| **Fatia 4** | Diário de momentos (texto, foto cifrada, linha do tempo, exportação álbum), Reflexão semanal 3 min (com revisão de gratidão do Item 14), "Meu lado", "Visão de fora" (7 min pós-esfriar) e Combinados           | 28–33 + 14 (6 itens)              |
| **Fatia 5** | Família e amigos (versão leve com notas, datas, presentes, fios abertos) e "Pensei em você" (intervalo por pessoa, último assunto, sem contador de atraso)                                                      | 34–35 (2 itens)                   |
| **Fatia 6** | Pesquisa sob pedido com IA (prévia mínima editável, opções reais com link/data/nota, modo sem IA, bloqueio determinístico contra julgamento e redação de mensagens) e fechamento                                | 36–39 (4 itens)                   |

## 4. Módulo e Dependências

- Novo módulo `Backend/src/relationships/` (zero ciclos em `lint:deps`):
  - Importa `RoutineModule` (para reservar `"Reservado"` e consultar janelas livres da semana seguinte — Itens 13, 25, 27, 46).
  - Não importa `GamificationModule`, `MemoryModule`, `NotesModule` nem `ProjectsModule`.
  - Na Fatia 3, leitura de Energia (Item 24) e janela protegida no Guardião (Item 26) seguem o princípio de acoplamento mínimo sem ciclos.
- Frontend dedicado em `Frontend/pages/home/room.vue` e `Frontend/features/relationships/` (todos os arquivos `< 400` linhas).

## 5. ADRs Relacionadas

- [ADR-002](002-module-separation.md) · [ADR-019](019-os-guardian-friendly-default-and-opt-in-executioner.md) · [ADR-024](024-progress-suggestions-and-city-places.md) · [ADR-025](025-single-owner-session.md) · [ADR-041](041-notices-with-the-app-closed.md) · [ADR-051](051-nutrition-kitchen-market-and-training-cycles.md)
