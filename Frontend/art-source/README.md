# art-source

Fontes da arte do app, **fora de `public/`** para não irem para o servidor (são PNGs de dezenas de MB).
O app carrega só as versões otimizadas em `public/imagens/` (`.webp`), geradas pelos scripts de `scripts/`.

| Pasta      | O que tem                                                                                                                                                                               | Quem lê                                                                                                                                |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `scenes/`  | as cenas grandes em PNG (`Entrada-expandida`, `Calendar-expandido`, `Projects-expandido`), a base limpa do saguão e a escada em caracol com os lampiões apagados e acesos (`Caracol-*`) | `scripts/hall-life` (`common.py`), `scripts/calendar-scene` (`build_calendar.py`), `scripts/hall-stair-lanterns` (`build_lanterns.py`) |
| `mockups/` | os 8 mockups de referência das salas, web e celular                                                                                                                                     | só referência visual                                                                                                                   |

Os arquivos `*-expandido.png` ficam fora do Git de propósito (são arte final pesada).
