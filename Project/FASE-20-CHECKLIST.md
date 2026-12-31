# Checklist — Fase 20: Relacionamentos

> **Arquitetura:** [ADR-052](adr/052-private-relationships-vault-and-care.md) · **Requisitos:** [REQUISITOS.md](REQUISITOS.md) (46 itens)
>
> **Decisões iniciais (30/12/2026):**
>
> - **Prioridade:** começar pelo essencial (Fatia 1: Diário Trancado/Privacidade + Mapa do Par + Captura em 5s + Fios Abertos), seguindo para Datas/Presentes → Tempo Protegido/Encontros → Diário/Reflexões → Família/Amigos → Pesquisa IA sob pedido.
> - **Diário Trancado (Item 40):** senha/PIN próprio cifrando o conteúdo em `AES-256-GCM` no banco (envelope DEK) + código de recuperação mostrado até a pessoa anotar, com opção de gerar outro + biometria opcional (WebAuthn) + bloqueio automático em 10 min.

## Fatia 1 — Cofre Trancado, Privacidade, Mapa do Par, Captura 5s e Fios Abertos (Itens 1–12, 33 base, 40–46)

- [x] Abrir ala **Quarto & Diário (`/home/room`)** na Casa do Herói (`HeroHouseView.vue`, `cityMapLandmarks.ts`) com modo **Pausar** (esconde área e silencia avisos sem apagar)
- [x] Cofre criptografado `Backend/src/relationships/` (`vault-crypto.util.ts`): AES-256-GCM por envelope DEK, `scrypt`, código de recuperação único, biometria WebAuthn opcional, token efêmero `X-Vault-Token` e auto-bloqueio em 10 min
- [x] Isolamento total: coleções em `NOT_EXPORTED` (`data-export.catalog.ts`) + grupo `relacionamentos` (`data-reset.catalog.ts`), zero eventos para Gamification/Memory/Busca, notificações discretas (`"Você tem um lembrete"`), exportação e exclusão completa por pessoa dentro do cofre
- [x] Detector local de segurança (`detectSafetyConcern`, Item 33) ativo em todo texto livre desde o primeiro registro
- [x] **Mapa do Par** (Itens 1–6): página do par com essencial visível de imediato (tamanhos, alergias, preferidos), busca por texto/categoria, notas com data e origem (`ela contou / eu percebi / é palpite`), aviso de revisão para notas antigas sem apagar histórico, **Quem é quem** e **Objetivos dela** (sem barra de progresso; marco vira fio aberto)
- [x] **Captura rápida em 5s e Fios abertos** (Itens 7–12): captura por texto/voz (incluindo atalho na captura existente), caixa a organizar com sugestão de categoria local, fios abertos com data, **Boas notícias** (lembrete dias depois + arquivo de conquistas) e **"Para a próxima conversa"** — sem nunca escrever ou enviar mensagem
- [x] Testes unitários Backend + Frontend e validação completa

## Fatia 2 — Cuidado no Dia a Dia, Datas Importantes e Presentes (Itens 13–21)

- [x] **Ajuda discreta** (Item 13): antes de período pesado dela, lista de ideias já usadas, vira bloco `"Reservado"` na agenda (Item 46) e pede confirmação no fim ("ajudou?")
- [x] **Gratidão específica** (Item 14 — captura): anotar o que ela fez (revisado na reflexão da Fatia 4)
- [x] **Datas importantes** (Item 15): avisos escalonados configuráveis (padrão 3 semanas, 1 semana e véspera) com notificação discreta
- [x] **Banco de presentes** (Itens 16–21): ligado à nota de origem (preço, link, prazo, orçamento), **"Ela pediu"** sempre no topo, **Presente-experiência** (data, reserva, validade), planejamento comprar/embrulhar/entregar com alerta antes do prazo, histórico com reação e **Mimo fora de data** desligável sem frequência fixa nem contador

## Fatia 3 — Encontros, Tempo Protegido e Silêncio do Guardião (Itens 22–27)

- [x] **Banco de encontros** (Itens 22–24): custo, duração, clima, energia necessária, "já fizemos / quero repetir", filtro **"Algo novo juntos"** e sugestão compatível com o dia, orçamento e Energia (Fase 14), lembrando reserva e deslocamento
- [x] **Tempo protegido** (Itens 25–27): encontros e rituais viram bloco `"Reservado"` na Rotina Invisível; Guardião cobre as distrações e os avisos do app esperam a janela acabar (sem expor motivo); aviso antecipado quando a próxima semana está lotada sem tempo reservado (falando da agenda, nunca da relação)

## Fatia 4 — Diário de Momentos, Reflexões, Visão de Fora e Combinados (Itens 28–33 + 14)

- [x] **Diário de momentos** (Item 28): texto, foto cifrada, data, linha do tempo e exportação em álbum
- [x] **Reflexão semanal opcional (3 min)** (Itens 14 e 29): o que foi bom, o que ela comentou que merece atenção, revisão das notas de gratidão específica (sem frase pronta) e o que quero dizer
- [x] **Meu lado** (Item 30): o que sinto, do que preciso e o que quero conversar (nunca lista de defeitos dela)
- [x] **Visão de fora pós-briga (7 min)** (Item 31): oferecido só após esfriar, em 4 passos guiados, sem placar nem veredito
- [x] **Combinados** (Item 32): acordos com data de revisão ("funciona / precisa mudar / não faz mais sentido", sem contar falhas)

## Fatia 5 — Família e Amigos (Itens 34–35)

- [x] **Versão leve para outras pessoas** (Item 34): notas, datas, presentes, fios abertos, exportação e exclusão individual
- [x] **"Pensei em você"** (Item 35): sugestão calma de mandar um oi no intervalo escolhido por pessoa + último assunto, sem contador de atraso à vista

## Fatia 6 — Pesquisa com IA Sob Pedido, Limites e Fechamento (Itens 36–39)

- [x] **Pesquisa sob pedido** (Itens 36–38): prompt registrado `relationships.research-suggestions`, prévia mínima editável obrigatória antes de enviar (sem nome, contato, saúde, brigas ou "Meu lado"), poucas opções reais com link/data/vínculo à nota, marcadas como sugestão e funcionando 100% com IA desligada
- [x] **Recusa determinística sem IA** (Item 39): pedidos de julgar brigas, avaliar relação ou redigir mensagens/cartas/desculpas nunca vão à IA e devolvem perguntas prontas para pensar
- [ ] QA manual completo desktop + mobile (`360px`) no Quarto & Diário (bloqueio/desbloqueio, biometria, recuperação, notificações discretas, modo Pausar e fluxos principais)

## Revisão de 31/12/2026

A conferência dos 46 itens achou 17 com falhas; elas foram corrigidas e cobertas por testes (`phase-20-gaps.spec.ts`
no Backend e `relationships-phase-20-gaps.spec.ts` no Frontend).

Para conferir no aparelho:

- **Biometria:** funciona nos navegadores com WebAuthn. O app Android não oferece WebAuthn; nele, o Quarto abre com a senha.
- **Voz:** o ditado do app depende do navegador. No app Android, usar o microfone do teclado.
- **Guardião no tempo protegido:** precisa das versões novas do app Android, do Guardião do Windows e da extensão.
- **Álbum de momentos no app Android:** o arquivo só sai com a extensão certa (`.html`) no APK novo.
