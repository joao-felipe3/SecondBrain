<template>
  <div class="library-props" aria-hidden="true">
    <!--
      Objetos da sala que reagem ao mouse. Só decoração: sem foco e fora do leitor de tela. O globo e o
      baú respondem ao clique (girar, abrir e fechar), sem mudar nada no aplicativo.
      Em repouso vale a arte pintada (menos na roda). Tudo fica sob a luz da sala (LibraryLights).
    -->
    <div
      v-for="p in PROPS"
      :key="p.id"
      class="prop"
      :class="[
        `is-${p.effect}`,
        {
          'is-spinning': p.effect === 'globe' && spinning,
          'is-open': p.effect === 'chest' && chestOpen,
        },
      ]"
      :style="p.style"
      :data-prop="p.id"
      @click="onClick(p.effect)"
    >
      <!-- Estandartes: luz e dobra de sombra descem pelo tecido; o emblema cintila -->
      <template v-if="p.effect === 'banner'">
        <div class="fx cloth-shade" :style="{ clipPath: p.clip }" />
        <div class="fx cloth-light" :style="{ clipPath: p.clip }" />
      </template>

      <!-- Globo: um reflexo atravessa a esfera; com um clique ela gira -->
      <template v-else-if="p.effect === 'globe'">
        <div class="globe-spin" :style="GLOBE_STYLE" @animationend="spinning = false" />
        <div class="fx soft-light" :style="{ clipPath: p.gloss }" />
        <div class="fx sweep" :style="{ clipPath: p.gloss }" />
      </template>

      <!-- Baú: luz escapa pela tampa e o fecho faísca; com um clique ele treme e abre -->
      <template v-else-if="p.effect === 'chest'">
        <svg class="fx seam" :viewBox="p.viewBox" preserveAspectRatio="none">
          <polyline class="seam-glow" :points="SEAM_POINTS" />
          <polyline class="seam-core" :points="SEAM_POINTS" />
        </svg>
        <div class="chest-closed" :style="{ ...p.art, clipPath: p.clip }" />
        <img
          class="cut chest-open"
          :src="spriteUrl('chest-open')"
          :style="boxStyle(SPRITES.chest, p.box)"
          alt=""
        />
        <div class="chest-flash" />
        <div v-if="chestOpen" class="hit" :style="CHEST_OPEN_HIT" />
      </template>

      <!-- Pena e tinteiro: reflexo sobe pela pena -->
      <template v-else-if="p.effect === 'quill'">
        <div class="fx sweep-up" :style="{ clipPath: p.gloss }" />
      </template>

      <!-- Bilhetes: o papel se solta um pouco da parede -->
      <template v-else-if="p.effect === 'note'">
        <div class="fx paper">
          <div class="paper-art" :style="{ ...p.art, clipPath: p.clip }" />
        </div>
      </template>

      <!-- Mapa: a rosa dos ventos acende e uma rota se desenha -->
      <template v-else-if="p.effect === 'map'">
        <div class="fx compass" :style="COMPASS_STYLE" />
        <span
          v-for="(dot, i) in ROUTE_DOTS"
          :key="i"
          class="fx route-dot"
          :style="{ ...pointStyle(dot, p.box), '--i': i }"
        />
        <span
          class="fx route-mark"
          :style="{ ...pointStyle(ROUTE_END, p.box), '--i': ROUTE_DOTS.length }"
        >
          ✕
        </span>
      </template>

      <!-- Frasco: brilho roxo e bolhas subindo -->
      <template v-else-if="p.effect === 'flask'">
        <div class="fx flask-glow" :style="LIQUID_STYLE" />
        <div class="liquid" :style="LIQUID_STYLE">
          <span v-for="n in 5" :key="n" class="fx bubble" :style="{ '--n': n }" />
        </div>
      </template>

      <!-- Ampulheta: o fio de areia corre -->
      <template v-else-if="p.effect === 'hourglass'">
        <div class="fx soft-light" :style="{ clipPath: p.clip }" />
        <div class="fx sand" :style="boxStyle(SAND_STREAM, p.box)">
          <span v-for="n in 3" :key="n" class="grain" :style="{ '--n': n }" />
        </div>
      </template>

      <!-- Caveira: brasa fraca nas órbitas -->
      <template v-else-if="p.effect === 'skull'">
        <span
          v-for="(eye, i) in EYES"
          :key="i"
          class="fx eye"
          :style="{ ...pointStyle(eye.at, p.box), '--r': eye.r }"
        />
      </template>

      <!-- Ervas: balançam no gancho sobre o fundo reconstruído -->
      <template v-else-if="p.effect === 'herbs' && p.herbs">
        <img
          class="fx cut plate"
          :src="spriteUrl(p.herbs.plate.name)"
          :style="boxStyle(p.herbs.plate, p.box)"
          alt=""
        />
        <img
          v-for="(bundle, i) in p.herbs.bundles"
          :key="bundle.name"
          class="fx cut bundle"
          :src="spriteUrl(bundle.name)"
          :style="{ ...boxStyle(bundle, p.box), ...swingStyle(bundle, i) }"
          alt=""
        />
      </template>

      <!-- Roda de latão: sempre redesenhada (sem a peça que preenchia uma fatia); os raios giram -->
      <template v-else-if="p.effect === 'wheel'">
        <div class="wheel" :style="boxStyle(WHEEL, p.box)">
          <img class="cut" :src="spriteUrl('wheel-plate')" alt="" />
          <div class="wheel-opening" :style="{ clipPath: WHEEL_CLIP }">
            <img class="cut wheel-spokes" :src="spriteUrl('wheel-spokes')" alt="" />
          </div>
          <img class="cut" :src="spriteUrl('wheel-top')" alt="" />
        </div>
      </template>

      <!-- Livro aberto: uma página vira -->
      <template v-else-if="p.effect === 'page'">
        <div class="fx page-turn" :style="PAGE_STYLE" />
      </template>

      <span
        v-for="(spark, i) in p.effect === 'chest' && chestOpen ? CHEST_TREASURE : p.sparks"
        :key="`spark-${i}`"
        class="fx spark"
        :style="{ ...pointStyle(spark, p.box), '--i': i }"
      />

      <div class="hit" :style="{ clipPath: p.clip }" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import {
  CHEST_OPEN_SHAPE,
  CHEST_SEAM,
  CHEST_TREASURE,
  FLASK_LIQUID,
  LIBRARY_GLOSS,
  LIBRARY_PROPS,
  LIBRARY_SPARKS,
  LIBRARY_SPRITES,
  MAP_COMPASS,
  MAP_ROUTE,
  SAND_STREAM,
  SKULL_EYES as EYES,
  artSlice,
  boxStyle,
  dotsAlong,
  pointStyle,
  shapeBox,
  shapeClip,
  spriteUrl,
  type LibraryPropEffect,
} from '~/composables/scene/useLibraryProps';

const SPRITES = LIBRARY_SPRITES;
const WHEEL = SPRITES.wheel;
const WHEEL_CLIP = `polygon(${WHEEL.opening.map(([x, y]) => `${x! * 100}% ${y! * 100}%`).join(', ')})`;

const PROPS = LIBRARY_PROPS.map((prop) => {
  const box = shapeBox(prop.shape, 2);
  const herbs = prop.effect === 'herbs' ? SPRITES[prop.id as 'herbs-left' | 'herbs-right'] : undefined;
  return {
    ...prop,
    box,
    herbs,
    style: boxStyle(box),
    clip: shapeClip(prop.shape, box),
    gloss: shapeClip(LIBRARY_GLOSS[prop.id] ?? prop.shape, box),
    viewBox: `${box.x} ${box.y} ${box.w} ${box.h}`,
    art: artSlice(box),
    sparks: LIBRARY_SPARKS[prop.id] ?? [],
  };
});

const boxOf = (id: string) => PROPS.find((p) => p.id === id)!.box;

const SEAM_POINTS = CHEST_SEAM.map((pt) => pt.join(',')).join(' ');
const ROUTE_DOTS = dotsAlong(MAP_ROUTE, 9);
const ROUTE_END = MAP_ROUTE[MAP_ROUTE.length - 1]!;
const COMPASS_STYLE = pointStyle(MAP_COMPASS, boxOf('map'));
const LIQUID_STYLE = boxStyle(FLASK_LIQUID, boxOf('flask'));
const PAGE_STYLE = boxStyle(SPRITES.page, boxOf('open-book'));
const GLOBE_STYLE = boxStyle(SPRITES.globe, boxOf('globe'));
const CHEST_OPEN_BOX = shapeBox(CHEST_OPEN_SHAPE);
const CHEST_OPEN_HIT = {
  ...boxStyle(CHEST_OPEN_BOX, boxOf('chest')),
  clipPath: shapeClip(CHEST_OPEN_SHAPE, CHEST_OPEN_BOX),
};

// Só enfeite: nada disto é salvo, e a sala volta ao normal ao reabrir a tela
const spinning = ref(false);
const chestOpen = ref(false);

function onClick(effect: LibraryPropEffect) {
  if (effect === 'globe') spinning.value = true;
  if (effect === 'chest') chestOpen.value = !chestOpen.value;
}

/** Cada feixe gira no próprio gancho, um pouco atrasado em relação ao vizinho. */
function swingStyle(
  bundle: { x: number; y: number; w: number; h: number; pivotX: number; pivotY: number },
  index: number,
): Record<string, string> {
  const x = ((bundle.pivotX - bundle.x) / bundle.w) * 100;
  const y = ((bundle.pivotY - bundle.y) / bundle.h) * 100;
  return {
    transformOrigin: `${x.toFixed(2)}% ${y.toFixed(2)}%`,
    '--swing': `${(3.4 - index * 0.5).toFixed(1)}deg`,
    '--swing-delay': `${(index * 0.16).toFixed(2)}s`,
  };
}
</script>

<!--
  Sem trava de prefers-reduced-motion, como em LibraryLights: no Windows com "efeitos de animação"
  desligados o navegador reporta reduce e nada disto apareceria. Aqui só há movimento sob o mouse.
-->
<style scoped src="./LibraryProps.css"></style>
