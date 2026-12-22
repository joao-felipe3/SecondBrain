# Herói do jogador: avatar que evolui (fase 6, #9)

Arte do herói que aparece no medalhão do banner do saguão e na ficha do aventureiro
(`features/hero/`). São 5 tiers de nível e itens equipáveis por cima, tudo no estilo pintado das cenas.

## A ideia: uma pose só, tudo no mesmo pixel

- **Tier** = uma pintura opaca do herói inteiro dentro do nicho (fundo incluso). Cada tier é uma
  **edição do anterior** ("troque só a roupa"). O `pick` alinha (ECC) ao tier anterior e trava o rosto e
  a mão livre (`lock.rects`), então a silhueta fica no mesmo lugar em todos.
- **Item** = diferença entre o tier 1 com o item pintado e o tier 1 sem ele. Sai um recorte com alfa que
  serve em **qualquer** tier, porque mão, costas e chão não mudam entre tiers. As mãos ficam sem luvas em
  todos os tiers, para a mão que segura a espada servir em todos.
- **Retrato** = recorte da mesma composição (`faceBox`). Não há arte extra.

## Fluxo

```
hero.json                 bíblia do personagem, tiers, slots, itens, regiões (frações da tela 1024×1536)
  generate.py backdrop    nicho vazio (referência de estilo = recorte do saguão)
  generate.py base        herói no tier 1 sobre o nicho
  generate.py tier        tier N como edição do tier N-1
  generate.py item        item pintado no tier 1
  generate.py retouch     correção pontual de uma variante (ex.: "só bigode e cavanhaque")
  generate.py pick        escolhe a variante: alinha ao tier 1 (itens) ou trava rosto/mão (tiers)
  build.py                extrai itens, confere tier × item, exporta WebP e o manifesto
```

```bash
python Frontend/scripts/hero-avatar/generate.py item --only botas-aladas   # 2 variantes (Gemini)
python Frontend/scripts/hero-avatar/generate.py pick botas-aladas 1
python Frontend/scripts/hero-avatar/build.py --check                       # só confere
python Frontend/scripts/hero-avatar/build.py                               # grava no site
```

- **Saídas:** `public/imagens/hero/` (`tier-<id>.webp`, `items/<id>.webp`, cerca de 1 MB) e
  `assets/data/hero-avatar.json`.
- **Requisitos:** os do Hall Life (`pillow`, `numpy`, `opencv-python-headless`). A chave vem de
  `Backend/.env` (`GEMINI_API_KEY`). Reaproveita `common.py` e `extract.py` de `scripts/hall-life/`.
- **Arquivos de trabalho:** `work/` (fora do git) guarda as variantes, as escolhidas e as folhas de revisão.
  - `work/previews/matrix.jpg`: todos os tiers × itens.
  - `work/previews/<id>-variants.jpg`: as variantes de cada geração.

## Novo item, passo a passo

1. Adicione o item em `hero.json` (`id`, `name`, `slot`, `prompt`). Nomeie a mão pelo **lado da
   imagem**: a mão livre é a do lado **esquerdo** da imagem.
2. Rode `generate.py item`, olhe a folha de variantes e rode `pick`.
3. Rode `build.py --check`. O "arrasto" mede quanto do item é roupa do tier 1 cobrindo uma roupa diferente
   num tier mais alto. Acima de 3% a combinação é reprovada e fica com borda vermelha na folha.
4. Se um tier reprovar, gere o item pintado **naquele tier** e ligue em `overrides` do item:
   `{ "veterano": "<id da imagem escolhida>" }`.
5. Rode `build.py` e confira no site: `/?heroLevel=20&heroEquip=arma:<id>&heroSheet=1`.

## Novo slot

Um slot novo precisa de:

- um `lockRect` (região onde o item pode existir);
- um `z` (ordem: capa 1, familiar 2, arma 3);
- o tipo `HeroSlot` e o rótulo em `features/hero/` (`useHeroAvatar.ts`, `HeroCharacterSheet.vue`).

## Armadilhas encontradas

- **O modelo desloca e escala um pouco a cada edição.** Sem o alinhamento do `pick`, a diferença pega o
  rosto inteiro deslocado: o rosto do aprendiz acabou dentro da capa.
- **O `change_mask` do Hall Life preenche buracos.** Para itens isso puxava a calça do aprendiz entre as
  abas da capa. O `build.py` só fecha buracos pequenos.
- **O modelo redesenha rejunte, chão e contorno da bota em volta do item.** São linhas finas: o `build.py`
  acha o miolo do item por abertura morfológica e mantém só o que encosta nele.
- **A cabeça (`keepOut`) nunca entra num item.** Senão a capa cobriria o diadema do lendário.
- **Confira coordenadas numa grade fina sobre a cabeça.** Numa grade de 5% a cada 1/20 da tela, ler os
  rótulos errado custou um `faceBox` 7% acima do rosto.

## Corpo vivo (protótipo, só o aprendiz)

O aprendiz também existe como **boneco animado** (o mesmo player dos NPCs do saguão,
`features/hall/composables/puppet.ts`), mexido por parâmetros contínuos que saem dos registros do jogador
(`stores/wellbeing.ts`, só no navegador):

| parâmetro | de onde vem                                 | o que muda                                         |
| --------- | ------------------------------------------- | -------------------------------------------------- |
| `massa`   | média de peso de 7 dias vs. base (+10% = 1) | corpo mais pesado (alvo de forma: warp + dissolve) |
| `cansaco` | energia abaixo de 45% (total em 10%)        | postura caída, respiração mais lenta, bocejos      |
| `animo`   | energia acima de 65% (total em 95%)         | gesto animado de vez em quando                     |

```bash
python Frontend/scripts/hero-avatar/rig_hero.py gen heavy        # aprendiz mais pesado (Gemini, 2 variantes)
python Frontend/scripts/hero-avatar/rig_hero.py pick heavy 1     # alinha e devolve o rosto do aprendiz
python Frontend/scripts/hero-avatar/rig_hero.py gen tired_eyes   # retalho de olhos cansados
python Frontend/scripts/hero-avatar/rig_hero.py gen yawn         # retalho de bocejo
python Frontend/scripts/hero-avatar/rig_hero.py build            # -> public/imagens/hero/puppet/aprendiz/
python Frontend/scripts/hero-avatar/rig_hero.py build --synthetic-heavy   # testa o morph sem Gemini
```

- **Sem as pinturas do Gemini** o build sai só com energia (postura, respiração, gestos); cada peça que
  falta fica de fora e entra sozinha no próximo build.
- **`--synthetic-heavy`** alarga a cintura em até 14% para testar o caminho todo. Marca o `puppet.json` com
  `"synthetic": true` e o teste `wellbeing.spec.ts` reprova: refaça o build sem a opção antes do commit.
- **Ossos, regiões, postura cansada e tempos** ficam em `hero.json` -> `rig` (frações da tela). Ajuste
  olhando o laboratório: `npm run dev` e `/hero-lab` (só em desenvolvimento; `?grid=1` mostra massa ×
  energia, `?massa=0.5&energia=0.2` começa nesses valores).
- **Folha de revisão do morph:** `work/previews/morph.jpg` (massa 0 / 0,25 / 0,5 / 0,75 / 1).
- **Conferência do build:** malha cobrindo a figura, loops fechando e, com corpo pesado, 97% dos vértices
  caindo na silhueta pesada em massa 1.
- **Na ficha** o boneco aparece no tier aprendiz, **com os itens**: `prepareHeroPuppet`
  (`features/hero/composables/heroPuppet.ts`) prende cada recorte a um osso na hora de carregar (manto e espada no
  `tronco`, o gato no `fixo`) e acrescenta o parâmetro `foco`, sem refazer o `puppet.json`. Nos outros tiers
  fica a pintura. As reações (tarefa feita, nível novo, foco) vêm do ator: ver
  [ADR-015](../../../Project/adr/015-hero-actor-and-stage.md).

Armadilhas do corpo vivo:

- **A pintura do aprendiz não está no mesmo pixel do nicho vazio** (o modelo desloca a cena ao pintar o
  herói). Sem alinhar o nicho antes da diferença, cada rejunte virava "personagem" e a malha cobria a tela
  inteira. O `rig_build.py` alinha (ECC) e fica só com a maior mancha (a tocha também difere).
- **O fundo do boneco é a pintura do aprendiz com o nicho vazio só onde o corpo passa:** a parede fica
  igual à do herói estático.
- **Importar `loop_rig.py` do Hall Life quebra:** o `rig.py` de lá faz `from generate import ...` e acharia
  o `generate.py` desta pasta. O `rig_build.py` tem a própria cópia de `thin`.

## Ferimentos (Vida baixa)

`wounds.py` desenha por código, sem Gemini, os curativos de `public/imagens/hero/wounds/`. Como o rosto está no mesmo
pixel nos cinco tiers, um recorte serve em todos. Quem escolhe é `woundOf` (`composables/utils/character.ts`): machucado
com a Vida abaixo de 50%, ferido abaixo de 25%. No boneco do aprendiz os curativos ficam presos ao osso `cabeca`, e
ferido liga o `cansaco`. Teste em `/hero-lab`.

## Privacidade

O rosto do herói foi descrito em **texto** a partir de uma foto do dono do projeto. A foto não foi enviada
ao Gemini, e as fotos de referência devem ficar em `work/`, que está fora do git.

Peso, exercício e energia ficam só no `localStorage` do navegador (`secondbrain:wellbeing:*`): o backend não
tem login, então dados de saúde não vão para o servidor. O corpo só segue os registros com a opção ligada na
ficha, e "Apagar registros" limpa tudo.
