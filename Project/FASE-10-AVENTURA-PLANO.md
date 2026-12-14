# Fase 10: Aventura, plano da fatia 1 (a floresta)

Escrito em 14/12/2026 a partir dos [requisitos](FASE-10-AVENTURA-REQUISITOS.md). Cobre AV1 a AV9, AV19 a AV21, AV23 e as
regras AV15 a AV18. Branch nova a partir da `main`: `feat/phase-10-adventure`.

## Escolhas que o plano assume

- **A quest é escolhida por você**, ligada a uma tarefa, antes de iniciar o foco. Sem escolha, o foco roda como hoje.
- **A campanha veste o combate, não o substitui.** HP, dano e inimigo da tarefa continuam como estão; a campanha decide
  o cenário, o monstro desenhado, o saque e a história.
- **A história é dado, não código:** os textos, as decisões e os efeitos ficam num arquivo de conteúdo lido pelo Backend.

## Passos

| #   | Passo                                             | Onde                                                           | Pronto quando                                               |
| --- | ------------------------------------------------- | -------------------------------------------------------------- | ----------------------------------------------------------- |
| 1   | Roteiro da floresta: 4 atos, 3 decisões, 2 finais | Texto neste `Project/`, depois `Backend/src/adventure/content` | Você leu e aprovou                                          |
| 2   | Regras puras: dado, saque, névoa, marcas          | `Backend/src/adventure/rules`                                  | Testes com o dado fixado                                    |
| 3   | Estado e API: quest, acampamento, decisão, poção  | `Backend/src/adventure` (módulo novo)                          | Foco concluído gera um acampamento uma única vez            |
| 4   | Escolha da quest e acampamento na pausa           | `Frontend/features/adventure`                                  | Um ciclo completo roda no navegador, com cenário provisório |
| 5   | Coleta no foco e monstro da região                | `CombatStage.vue`, `PixelArena.vue`                            | O herói colhe (animação `gather`) ou luta                   |
| 6   | Mapa com névoa e lamparina                        | `Frontend/features/adventure`                                  | O foco revela um trecho; a lamparina mostra o risco         |
| 7   | Saguão começa só com Agda e Brasa                 | `GuildNpcLayer.vue`, fala do Gloin, `useHallMusic.ts`          | Nara e Bram aparecem depois da floresta                     |
| 8   | Crônica e relíquia do final                       | `Backend/src/chronicles`                                       | Cada final gera a sua crônica                               |
| 9   | Arte definitiva                                   | Cenários de floresta e acampamento, erva, chefe                | Você aprovou no `/hero-lab`                                 |

Os passos 1 e 9 não dependem de código. O 9 pode começar assim que o roteiro for aprovado.

## Como o ciclo funciona por dentro

1. O foco termina e o app publica o evento de sessão registrada (`pomodoro.events.ts`), que já existe.
2. O módulo `adventure` escuta: rola o saque, revela a névoa e guarda um acampamento pendente.
3. Na pausa, a tela busca o acampamento, mostra o relato e as decisões.
4. A resposta grava as marcas; a Sanidade muda pelo mesmo registro que o resto do app usa.
5. Pular a pausa descarta a decisão e mantém o saque.

No passo 7, quem aparece no Saguão é decidido em `Frontend/features/hall/composables/useHallRoster.ts`. No Final B a mesa do
mapa é a variante só com o Bram. No Modo minimalista o Saguão fica cheio. O recorte do
gato perdeu uma beirada da mesa da lareira: se ele for gerado de novo, conferir a borda esquerda.

## Arte que falta

| Item                  | Proposta                                            |
| --------------------- | --------------------------------------------------- |
| Ervas de mana e poção | Desenhadas por script, como os efeitos              |
| Monstros              | Slime e goblin que já existem                       |
| Chefe da floresta     | Um líder goblin, variação do goblin atual           |
| Mesa do mapa sem Nara | Variante da vinheta `planners-table` para o Final B |

O cenário do acampamento e os retratos do rapaz e dos goblins foram gerados com o Gemini (`scripts/adventure/generate_art.py`). Os
demais retratos são recortes das vinhetas do Saguão (`scripts/adventure/portraits.py`).

O fundo do foco na floresta (`floresta-foco.webp`) também veio do Gemini. A erva de mana foi desenhada por script
(`scripts/adventure/herb.py`).

No passo 9 nada passou pelo Gemini: o chefe é o goblin recolorido com coroa (`scripts/adventure/chief.py`), a mesa sem a
Nara é um recorte da vinheta (`scripts/adventure/table_bram.py`, a rodar de novo se o `hall-life` for reexportado) e a poção
é pixel art (`scripts/adventure/herb.py`).

Cada imagem nova entra em [LICENSES.md](../scripts/action-sprites/LICENSES.md).

## Cuidados

- **Fase 12:** o único arquivo compartilhado é o `PomodoroWidget.vue`. O acampamento entra como um componente próprio,
  para a mudança nele ser de poucas linhas.
- **Testes:** sem Gemini e sem o banco real; nada de `test:e2e` inteiro.
- **Disco C:** conferir o espaço antes de renderizar arte.
