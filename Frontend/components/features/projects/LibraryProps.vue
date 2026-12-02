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
<style scoped>
.library-props {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  /* os tamanhos em cqw medem o palco (o contêiner fica nele: aqui isolaria a mistura de cores) */
}

.prop {
  position: absolute;
}

/* área do mouse no formato do objeto; cursor normal, para não parecer um botão */
.hit {
  position: absolute;
  inset: 0;
  pointer-events: auto;
}

/* só o globo e o baú respondem ao clique */
.is-globe .hit,
.is-chest .hit {
  cursor: pointer;
}

/* Cada camada controla a própria opacidade: num pai comum, a mistura de cor não alcançaria a arte */
.fx {
  position: absolute;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.35s ease;
}

.prop:hover .fx {
  opacity: 1;
}

.cloth-shade,
.cloth-light,
.soft-light,
.sweep,
.sweep-up,
.paper-art {
  inset: 0;
}

.paper-art {
  position: absolute;
}

/* ---------- Estandartes ---------- */
.cloth-light {
  background: linear-gradient(168deg, transparent 40%, rgba(255, 244, 214, 0.95) 49%, transparent 58%) 0
    0 / 100% 260%;
  mix-blend-mode: overlay;
}

.cloth-shade {
  background: repeating-linear-gradient(
      172deg,
      transparent 0 12%,
      rgba(20, 8, 4, 0.55) 22%,
      transparent 34%
    )
    0 0 / 100% 200%;
  mix-blend-mode: soft-light;
}

.is-banner:hover .cloth-light {
  animation: clothRun 2.6s ease-in-out infinite;
}

.is-banner:hover .cloth-shade {
  animation: clothFold 1.7s ease-in-out infinite alternate;
}

@keyframes clothRun {
  from {
    background-position: 0 100%;
  }
  to {
    background-position: 0 -62.5%;
  }
}

@keyframes clothFold {
  from {
    background-position: 0 100%;
  }
  to {
    background-position: 0 55%;
  }
}

/* ---------- Luz suave e reflexos ---------- */
.soft-light {
  background: radial-gradient(
    ellipse at 45% 30%,
    rgba(255, 226, 170, 0.85) 0%,
    rgba(255, 206, 130, 0.35) 45%,
    transparent 78%
  );
  mix-blend-mode: soft-light;
}

@keyframes breathe {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.55;
  }
}

.sweep {
  background: linear-gradient(105deg, transparent 45%, rgba(255, 240, 200, 0.42) 50%, transparent 55%)
    100% 0 / 300% 100%;
  mix-blend-mode: screen;
}

.is-globe:hover .sweep {
  animation: sweepAcross 2.2s ease-in-out infinite;
}

@keyframes sweepAcross {
  0% {
    background-position: 100% 0;
  }
  60%,
  100% {
    background-position: 0 0;
  }
}

.sweep-up {
  background: linear-gradient(28deg, transparent 45%, rgba(255, 224, 140, 0.55) 50%, transparent 55%) 0
    0 / 100% 300%;
  mix-blend-mode: screen;
}

.is-quill:hover .sweep-up {
  animation: sweepUp 2.2s ease-in-out infinite;
}

@keyframes sweepUp {
  0% {
    background-position: 0 0;
  }
  65%,
  100% {
    background-position: 0 100%;
  }
}

/* ---------- Faíscas de quatro pontas ---------- */
.spark {
  width: 1.1cqw;
  height: 1.1cqw;
  transform: translate(-50%, -50%) scale(0.2);
  background:
    radial-gradient(ellipse 50% 7% at 50% 50%, #fff6d6 0%, transparent 100%),
    radial-gradient(ellipse 7% 50% at 50% 50%, #fff6d6 0%, transparent 100%),
    radial-gradient(circle at 50% 50%, rgba(255, 206, 110, 0.9) 0%, transparent 28%);
  mix-blend-mode: screen;
}

.prop:hover .spark {
  animation: twinkle 1.8s ease-in-out infinite;
  animation-delay: calc(var(--i) * 0.43s);
}

@keyframes twinkle {
  0%,
  100% {
    opacity: 0;
    transform: translate(-50%, -50%) scale(0.2) rotate(0deg);
  }
  35% {
    opacity: 1;
    transform: translate(-50%, -50%) scale(1) rotate(24deg);
  }
  70% {
    opacity: 0;
    transform: translate(-50%, -50%) scale(0.4) rotate(40deg);
  }
}

/* ---------- Baú ---------- */
.seam {
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  mix-blend-mode: screen;
}

.seam polyline {
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.seam-glow {
  stroke: rgba(255, 176, 60, 0.75);
  stroke-width: 12;
  filter: blur(0.3cqw);
}

.seam-core {
  stroke: #ffe9ae;
  stroke-width: 2.5;
}

.is-chest:hover .seam {
  animation: breathe 1.9s ease-in-out 0.35s infinite;
}

/* ---------- Bilhetes ---------- */
.paper {
  inset: 0;
  transform-origin: 50% 6%;
  filter: drop-shadow(0 0.2cqw 0.18cqw rgba(24, 10, 2, 0.6));
  transition:
    opacity 0.2s ease,
    transform 0.35s ease;
}

.prop:hover .paper {
  transform: scale(1.07) rotate(-1.6deg);
}

/* ---------- Mapa ---------- */
.compass {
  width: 2.4cqw;
  height: 2.4cqw;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: radial-gradient(
    circle,
    rgba(255, 224, 140, 0.85) 0%,
    rgba(255, 190, 80, 0.35) 40%,
    transparent 70%
  );
  mix-blend-mode: screen;
}

.is-map:hover .compass {
  animation: breathe 1.8s ease-in-out 0.35s infinite;
}

.route-dot {
  width: 0.2cqw;
  height: 0.2cqw;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: #7a1d0c;
}

.route-mark {
  transform: translate(-50%, -50%);
  color: #8e1408;
  font-size: 0.85cqw;
  font-weight: 700;
  line-height: 1;
}

/* a rota aparece ponto a ponto */
.prop:hover .route-dot,
.prop:hover .route-mark {
  transition: opacity 0.2s ease;
  transition-delay: calc(var(--i) * 0.045s);
}

/* ---------- Frasco ---------- */
.flask-glow {
  border-radius: 50%;
  background: radial-gradient(ellipse, rgba(206, 110, 255, 0.85) 0%, transparent 72%);
  mix-blend-mode: screen;
  scale: 1.6;
}

.is-flask:hover .flask-glow {
  animation: breathe 2.1s ease-in-out 0.35s infinite;
}

.liquid {
  position: absolute;
}

.bubble {
  bottom: 8%;
  left: calc(var(--n) * 17% - 6%);
  width: 0.28cqw;
  height: 0.28cqw;
  border-radius: 50%;
  border: 1px solid rgba(246, 222, 255, 0.95);
}

.prop:hover .bubble {
  animation: bubbleUp 1.5s ease-in infinite;
  animation-delay: calc(var(--n) * -0.47s);
}

@keyframes bubbleUp {
  0% {
    opacity: 0;
    transform: translateY(0) scale(0.6);
  }
  25% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translateY(-0.95cqw) scale(1.1);
  }
}

/* ---------- Ampulheta ---------- */
.sand {
  overflow: hidden;
}

.sand::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 38%;
  width: 24%;
  background: linear-gradient(rgba(255, 214, 130, 0.35), #ffd27a);
}

.grain {
  position: absolute;
  left: 22%;
  top: -14%;
  width: 56%;
  height: 14%;
  border-radius: 50%;
  background: #fff0c2;
}

.prop:hover .grain {
  animation: sandFall 0.75s linear infinite;
  animation-delay: calc(var(--n) * -0.25s);
}

@keyframes sandFall {
  from {
    top: -20%;
  }
  to {
    top: 100%;
  }
}

/* ---------- Caveira ---------- */
.eye {
  /* raio em px da arte (2560 de largura) */
  width: calc(var(--r) * 2cqw / 25.6);
  height: calc(var(--r) * 2cqw / 25.6);
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: radial-gradient(
    circle,
    rgba(255, 196, 96, 0.95) 0%,
    rgba(255, 110, 30, 0.45) 45%,
    transparent 72%
  );
  mix-blend-mode: screen;
}

.is-skull:hover .eye {
  animation: breathe 2.8s ease-in-out 0.35s infinite;
}

/* ---------- Recortes (ervas e roda) ---------- */
.cut {
  position: absolute;
  max-width: none;
  user-select: none;
}

/* paradas, as ervas são iguais à arte: entram e saem depressa */
.is-herbs .cut {
  transition: opacity 0.12s ease;
}

.is-herbs:hover .bundle {
  animation: swing 3.4s ease-in-out both;
  animation-delay: var(--swing-delay);
}

@keyframes swing {
  0%,
  100% {
    transform: rotate(0);
  }
  12% {
    transform: rotate(var(--swing));
  }
  30% {
    transform: rotate(calc(var(--swing) * -0.8));
  }
  48% {
    transform: rotate(calc(var(--swing) * 0.55));
  }
  65% {
    transform: rotate(calc(var(--swing) * -0.33));
  }
  82% {
    transform: rotate(calc(var(--swing) * 0.15));
  }
}

.wheel {
  position: absolute;
}

.wheel .cut,
.wheel-opening {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.wheel-spokes {
  transition: transform 0.8s ease-in-out;
}

.prop:hover .wheel-spokes {
  transform: rotate(45deg);
  transition: transform 1.2s cubic-bezier(0.45, 0, 0.2, 1) 0.1s;
}

/* ---------- Globo girando ---------- */
.globe-spin {
  position: absolute;
  background: url('/imagens/library/globe-spin.webp') 0 0 / 9600% 100% no-repeat;
  opacity: 0;
}

.is-spinning .globe-spin {
  opacity: 1;
  animation: spinGlobe 3.4s steps(96, jump-none) both;
}

/* os reflexos do mouse não acompanham o giro: somem enquanto ele roda */
.prop.is-spinning .fx {
  opacity: 0;
}

@keyframes spinGlobe {
  from {
    background-position: 0 0;
  }
  to {
    background-position: 100% 0;
  }
}

/* ---------- Baú abrindo: treme, solta um clarão e aparece aberto ---------- */
.chest-closed {
  position: absolute;
  inset: 0;
  opacity: 0;
}

.is-open .chest-closed {
  animation: chestShake 0.36s linear both;
}

.chest-open {
  opacity: 0;
  transform: scaleY(0.92);
  transform-origin: 50% 96%;
  transition: opacity 0.12s ease;
}

.is-open .chest-open {
  opacity: 1;
  transform: none;
  transition:
    opacity 0.05s linear 0.34s,
    transform 0.45s cubic-bezier(0.3, 1.8, 0.5, 1) 0.34s;
}

.chest-flash {
  position: absolute;
  inset: -45% -30% 5%;
  border-radius: 50%;
  background: radial-gradient(
    ellipse at 50% 58%,
    rgba(255, 244, 196, 0.95) 0%,
    rgba(255, 196, 84, 0.55) 28%,
    transparent 68%
  );
  mix-blend-mode: screen;
  opacity: 0;
}

.is-open .chest-flash {
  animation: chestFlash 0.85s ease-out 0.24s both;
}

/* aberto, não há mais fresta; o tesouro cintila duas vezes sozinho */
.prop.is-open .seam {
  opacity: 0;
}

.prop.is-open:not(:hover) .spark {
  animation: twinkle 1.6s ease-in-out 2;
  animation-delay: calc(0.5s + var(--i) * 0.22s);
}

@keyframes chestShake {
  0% {
    opacity: 1;
    transform: none;
  }
  18% {
    transform: translate(-1.6%, 0) rotate(-1.4deg);
  }
  38% {
    transform: translate(1.6%, -1%) rotate(1.4deg);
  }
  58% {
    transform: translate(-1.4%, 0) rotate(-1.1deg);
  }
  78% {
    transform: translate(1.2%, -1.5%) rotate(0.8deg);
  }
  96% {
    opacity: 1;
    transform: none;
  }
  100% {
    opacity: 0;
  }
}

@keyframes chestFlash {
  0% {
    opacity: 0;
    transform: scale(0.5);
  }
  22% {
    opacity: 1;
    transform: scale(1);
  }
  100% {
    opacity: 0;
    transform: scale(1.15);
  }
}

/* ---------- Página ---------- */
.page-turn {
  background: url('/imagens/library/page-turn.webp') 0 0 / 1600% 100% no-repeat;
  transition: opacity 0.15s ease;
}

.is-page:hover .page-turn {
  animation: turnPage 1.25s steps(16, jump-none) 0.05s both;
}

@keyframes turnPage {
  from {
    background-position: 0 0;
  }
  to {
    background-position: 100% 0;
  }
}
</style>
