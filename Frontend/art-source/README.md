# art-source

Fontes da arte do app, **fora de `public/`** para não irem para o servidor (são PNGs de dezenas de MB).
O app carrega só as versões otimizadas em `public/imagens/` (`.webp`), geradas pelos scripts de `scripts/`.

| Pasta      | O que tem                                                                                                          | Quem lê                                                                           |
| ---------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| `scenes/`  | as cenas grandes em PNG (`Entrada-expandida`, `Calendar-expandido`, `Projects-expandido`) e a base limpa do saguão | `scripts/hall-life` (`common.py`), `scripts/calendar-scene` (`build_calendar.py`) |
| `mockups/` | os 8 mockups de referência das salas, web e celular                                                                | só referência visual                                                              |
| `archive/` | arte sem uso hoje (moedas do balcão, porta fechada, chama de 8 quadros)                                            | nada                                                                              |

`Calendar-expandido.png` e `Projects-expandido.png` ficam fora do Git de propósito (são arte final pesada).
