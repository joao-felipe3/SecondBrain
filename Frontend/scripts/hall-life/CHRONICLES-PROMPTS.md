# Salão de Crônicas: imagens extras para animar o Bardo e o Mestre

O Bardo e o Mestre já se mexem em tempo real (marionete, mesma técnica do Saguão). O que está pronto, sem imagem nova:

- **Bardo:** cabeça acompanha o ritmo, mão direita dedilha, mão esquerda troca de acorde, pé marca o tempo.
- **Mestre:** respira, balança o corpo de leve, a cabeça acompanha a leitura, o livro oscila.

O que falta precisa de **desenho novo**, porque a deformação 2D não inventa o que não existe (olho fechado, boca aberta, mão virando página). Cada imagem abaixo é uma **edição do quadro A** do personagem.

## Como gerar

1. Abra o Gemini (modelo de imagem, `gemini-3-pro-image`) e anexe o quadro A:
   - Bardo: `Frontend/scripts/hall-life/work-chronicles/raw/chronicles-bard/a-3.png` (3:4, 1792×2400)
   - Mestre: `Frontend/scripts/hall-life/work-chronicles/raw/chronicles-mentor/a-7.png` (3:4, 1792×2400)
2. Cole o **texto de base** e, no fim, **uma** das linhas "Change ONLY this".
3. Gere 2 variações de cada. **Olhe antes de repetir** (o modelo costuma copiar a pose do quadro A: reformule o pedido em vez de insistir).
4. Salve a melhor como `overlay_<nome>.png` na mesma pasta do quadro A (`raw/<id>/`), com o nome da tabela. Mantenha o **mesmo tamanho** do quadro A (se vier outro tamanho, tudo bem, o pipeline redimensiona, mas não corte nem desloque).
5. Me avise os nomes: eu ligo no `vignettes-chronicles.json` (trocas de rosto presas ao osso da cabeça, poses de braço, estados de fala) e rodo `loop_rig.py`.

## Texto de base (cole sempre)

```
This image is a hand-drawn 2D illustration of a medieval fantasy guild hall. Edit it. Change ONLY this: {CHANGE}.
Keep every other pixel identical: the same character with the same design, colors, outline thickness, cel shading,
size and position, the same stool/floor/wall, the same framing and the same illustration style. The character must
stay fully drawn and solid (no motion blur, no ghosting, no double outlines). Do not add any object or text.
```

## Bardo (`chronicles-bard`)

| Arquivo                 | `{CHANGE}`                                                                                                                                                                          | Para quê                                    |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `overlay_blink.png`     | `his eyes are closed, relaxed eyelids, as if blinking; everything else exactly the same`                                                                                            | piscar                                      |
| `overlay_sing1.png`     | `his mouth is slightly open as if singing a soft note, eyes still looking down at the lute`                                                                                         | cantar (boca meio aberta)                   |
| `overlay_sing2.png`     | `his mouth is wide open singing a full note, eyebrows slightly raised, eyes still looking down at the lute`                                                                         | cantar (boca aberta)                        |
| `overlay_smile.png`     | `he has a wide happy smile with teeth showing, eyes closed with joy`                                                                                                                | final da música / crônica pronta            |
| `overlay_lookup.png`    | `his head is raised and turned to look straight out of the image at the viewer, a friendly smirk, hands and lute unchanged`                                                         | olhar para quem lê                          |
| `overlay_lookleft.png`  | `his head is turned slightly to the LEFT side of the image, eyes looking toward the left, hands and lute unchanged`                                                                 | olhar para o Diário                         |
| `overlay_lookright.png` | `his head is turned slightly to the RIGHT side of the image, eyes looking toward the right, hands and lute unchanged`                                                               | olhar para o Mestre                         |
| `overlay_nofeather.png` | `remove the feather from his cap completely; paint the cap and the wall behind where the feather was; nothing else changes`                                                         | a pena balançar sozinha (vira peça própria) |
| `overlay_noarm.png`     | `remove his right forearm and hand (the one strumming, on the LEFT side of the image) and paint the lute body, strings and doublet that would be behind them`                       | dedilhar com fundo limpo sob a mão          |
| `overlay_flourish.png`  | `his strumming hand (the one on the LEFT side of the image) is lifted high above the lute in a flourish, fingers spread, as at the end of a song; the other hand stays on the neck` | mão levantada no fim da música              |
| `overlay_bow.png`       | `he leans forward in a small seated bow, head tilted down, cap brim lower, hands and lute following the lean`                                                                       | agradecer ao entregar a crônica             |

## Mestre (`chronicles-mentor`)

| Arquivo                 | `{CHANGE}`                                                                                                                                                           | Para quê                                  |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `overlay_blink.png`     | `his eyes are closed, relaxed eyelids, as if blinking; everything else exactly the same`                                                                             | piscar                                    |
| `overlay_lookup.png`    | `he lifts his eyes from the book and looks straight out of the image at the viewer with a calm, wise expression; head slightly raised, book unchanged`               | olhar para quem lê                        |
| `overlay_talk1.png`     | `his mouth is slightly open as if speaking, the grey beard moving a little with the jaw`                                                                             | falar (meia boca)                         |
| `overlay_talk2.png`     | `his mouth is open wider as if saying a long vowel, the grey beard pulled down a little by the jaw`                                                                  | falar (boca aberta)                       |
| `overlay_nod.png`       | `he nods once: head tilted forward and down, the hood following, eyes on the book`                                                                                   | concordar ao registrar o conselho         |
| `overlay_smile.png`     | `a faint warm smile under the beard, eyes crinkled, looking at the viewer`                                                                                           | encerrar a conversa                       |
| `overlay_page1.png`     | `his hand holding the book (the one on the RIGHT side of the image) lifts the corner of the right page with two fingers, the page starts to curl up`                 | virar a página (1/3)                      |
| `overlay_page2.png`     | `the right page of the open book is standing up in the middle of being turned, seen edge-on, his fingers still holding its corner`                                   | virar a página (2/3)                      |
| `overlay_page3.png`     | `the page has been turned and lies flat on the left side of the open book; his hand returns under the book; new page visible on the right`                           | virar a página (3/3)                      |
| `overlay_nostaff.png`   | `remove the wooden staff completely and paint the wall and floor that would be behind it; his left hand (on the LEFT side of the image) stays closed around nothing` | bater o cajado no chão (cajado vira peça) |
| `overlay_closebook.png` | `the book is closed and held against his chest with his right hand, the other hand still on the staff, looking at the viewer`                                        | pose de "conversa" (fechou o livro)       |
| `overlay_point.png`     | `his book hand is lowered to his side holding the closed book, and his index finger points forward toward the viewer's left, mouth slightly open as if explaining`   | gesto de orientar                         |

## Dicas que economizam crédito

- Gere **primeiro** `blink` e `talk1/talk2` do Mestre e `blink` e `sing1/sing2` do Bardo: são só rosto e rendem a maior vida por imagem.
- Giros de cabeça (`look*`) e braços (`page*`, `flourish`) são os mais difíceis para o modelo; se vier cópia do quadro A, descreva a pose pelo **lado da imagem** ("a mão do lado direito da imagem"), nunca por "mão direita".
- Para suavizar giros e viradas de página uso interpolação grátis (RIFE) entre os quadros que você gerar; não precisa pedir quadros intermediários.
- Não precisa de fundo transparente: o recorte é por máscara.
