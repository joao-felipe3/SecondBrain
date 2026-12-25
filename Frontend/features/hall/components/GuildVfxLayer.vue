<template>
  <div ref="layer" class="vfx-layer">
    <!-- brilho da lareira à parte: fica ACIMA das vinhetas da frente (marionete da mesa da lareira),
         senão a área coberta por elas não recebe o pulso de luz e destoa do chão em volta -->
    <div v-if="part === 'hearth-glow'" class="hearth-area">
      <div class="hearth-fire-glow"></div>
    </div>
    <template v-else>
      <!-- Tocha 1 (Parede Esquerda) -->
      <div class="torch-container torch-1">
        <div class="torch-light-glow"></div>
        <div class="fire-sprite"></div>
      </div>

      <!-- Tocha 2 (Mural Interno / Quadro de Missões) -->
      <div class="torch-container torch-2">
        <div class="torch-light-glow"></div>
        <div class="fire-sprite"></div>
      </div>

      <!-- Tocha 3 (Pilastra Centro-Esquerda) -->
      <div class="torch-container torch-3">
        <div class="torch-light-glow"></div>
        <div class="fire-sprite"></div>
      </div>

      <!-- Tocha 4 (Pilastra Centro-Direita) -->
      <div class="torch-container torch-4">
        <div class="torch-light-glow"></div>
        <div class="fire-sprite"></div>
      </div>

      <!-- Tocha 5 (Mezanino Superior Esquerdo) -->
      <div class="torch-container torch-5">
        <div class="torch-light-glow"></div>
        <div class="fire-sprite"></div>
      </div>

      <!-- Tocha 6 (Mezanino Superior Direito) -->
      <div class="torch-container torch-6">
        <div class="torch-light-glow"></div>
        <div class="fire-sprite"></div>
      </div>

      <!-- Tocha 7 (Térreo Fundo Esquerdo) -->
      <div class="torch-container torch-7">
        <div class="torch-light-glow"></div>
        <div class="fire-sprite"></div>
      </div>

      <!-- Tocha 8 (Térreo Fundo Direito) -->
      <div class="torch-container torch-8">
        <div class="torch-light-glow"></div>
        <div class="fire-sprite"></div>
      </div>

      <!-- Tocha 9 (Mezanino Esquerdo Extremo - Parede Escada) -->
      <div class="torch-container torch-9">
        <div class="torch-light-glow"></div>
        <div class="fire-sprite"></div>
      </div>

      <!-- Tocha 10 (Mezanino Direito Extremo - apenas Desktop Expandido) -->
      <div class="torch-container torch-10">
        <div class="torch-light-glow"></div>
        <div class="fire-sprite"></div>
      </div>

      <!-- Tocha 11 (Ao lado da pilastra Centro-Esquerda - apenas Desktop Expandido) -->
      <div class="torch-container torch-11">
        <div class="torch-light-glow"></div>
        <div class="fire-sprite"></div>
      </div>

      <!-- Tocha 12 (Ao lado da pilastra Centro-Direita - apenas Desktop Expandido) -->
      <div class="torch-container torch-12">
        <div class="torch-light-glow"></div>
        <div class="fire-sprite"></div>
      </div>

      <!-- Tocha 13 (Parede Esquerda fora da safe zone - apenas Desktop Expandido) -->
      <div class="torch-container torch-13">
        <div class="torch-light-glow"></div>
        <div class="fire-sprite"></div>
      </div>

      <!-- Velas das Mesas de Primeiro Plano -->
      <div class="torch-container candle-flame dc-1">
        <div class="torch-light-glow candle-glow"></div>
        <div class="fire-sprite"></div>
      </div>
      <div class="torch-container candle-flame dc-2">
        <div class="torch-light-glow candle-glow"></div>
        <div class="fire-sprite"></div>
      </div>

      <!-- Andar de cima (abóbadas, lustres e tochas do mezanino superior): fora do enquadramento do
           desktop, aparece no mobile (câmera vertical) e no ultrawide. Posições em pixels da imagem. -->
      <div
        v-for="(l, k) in CEILING_LIGHTS"
        :key="k"
        class="torch-container"
        :class="l.kind === 'candle' ? 'candle-flame ceiling-candle' : 'ceiling-torch'"
        :style="ceilingStyle(l, k)"
      >
        <div class="torch-light-glow" :class="{ 'candle-glow': l.kind === 'candle' }"></div>
        <div class="fire-sprite"></div>
      </div>

      <!-- Lareira ao Fundo + Labaredas + Fagulhas (.hearth-flames); o brilho vai na camada part="hearth-glow" -->
      <div class="hearth-area hearth-flames">
        <div class="hearth-flame-mask">
          <div class="fire-sprite hearth-sprite"></div>
        </div>
        <span class="spark spark-1"></span>
        <span class="spark spark-2"></span>
        <span class="spark spark-3"></span>
        <span class="spark spark-4"></span>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
// Camada de efeitos visuais (tochas, lustres, velas + lareira e fagulhas 2D).
// Mesmas posições no desktop e no mobile: o mobile é uma câmera sobre o mesmo palco.
import { ref } from 'vue';
import { useOffscreenRest } from '~/features/hall/composables/useOffscreenRest';
import { HALL_STAGE_MODES, imageToStageRect } from '~/composables/scene/useSceneSpace';

withDefaults(
  defineProps<{
    /** 'effects': tochas, velas, labaredas e fagulhas; 'hearth-glow': só o brilho da lareira (camada de cima) */
    part?: 'effects' | 'hearth-glow';
  }>(),
  { part: 'effects' },
);

const layer = ref<HTMLElement | null>(null);
useOffscreenRest(layer, '.torch-light-glow');

interface CeilingLight {
  kind: 'torch' | 'candle';
  /** centro da chama pintada e largura dela, em pixels da imagem 5056x3392 */
  x: number;
  y: number;
  w: number;
}

/** chamas pintadas no andar de cima da cena expandida (fora do enquadramento do desktop) */
const CEILING_LIGHTS: CeilingLight[] = [
  // tochas das paredes do andar de cima
  { kind: 'torch', x: 897, y: 59, w: 120 },
  { kind: 'torch', x: 1678, y: 58, w: 120 },
  { kind: 'torch', x: 3581, y: 62, w: 115 },
  { kind: 'torch', x: 4390, y: 63, w: 110 },
  { kind: 'torch', x: 4456, y: 869, w: 125 },
  { kind: 'torch', x: 1947, y: 585, w: 66 },
  { kind: 'torch', x: 3242, y: 586, w: 66 },
  { kind: 'torch', x: 2257, y: 736, w: 70 },
  { kind: 'torch', x: 2927, y: 743, w: 72 },
  // lustre de cima
  { kind: 'candle', x: 2430, y: 16, w: 30 },
  { kind: 'candle', x: 2717, y: 18, w: 30 },
  { kind: 'candle', x: 2363, y: 122, w: 28 },
  { kind: 'candle', x: 2794, y: 82, w: 30 },
  // lustre do meio
  { kind: 'candle', x: 2445, y: 430, w: 28 },
  { kind: 'candle', x: 2489, y: 381, w: 24 },
  { kind: 'candle', x: 2583, y: 369, w: 22 },
  { kind: 'candle', x: 2678, y: 382, w: 24 },
  { kind: 'candle', x: 2731, y: 423, w: 28 },
  // lustre de baixo
  { kind: 'candle', x: 2524, y: 609, w: 20 },
  { kind: 'candle', x: 2588, y: 603, w: 18 },
  { kind: 'candle', x: 2654, y: 611, w: 20 },
];

const pct = (v: number) => `${+(v * 100).toFixed(4)}%`;

/** chama centrada no ponto pintado; tochas 72:108, velas 14:21 (mesmas proporções das outras) */
function ceilingStyle(l: CeilingLight, k: number): Record<string, string> {
  const h = l.w * (l.kind === 'torch' ? 108 / 72 : 21 / 14);
  const r = imageToStageRect(
    { x: l.x - l.w / 2, y: l.y - h * 0.6, w: l.w, h },
    HALL_STAGE_MODES.desktop,
  );
  return {
    left: pct(r.x),
    top: pct(r.y),
    width: pct(r.w),
    '--light-delay': `${((k * 0.37) % 1.4).toFixed(2)}s`,
  };
}
</script>

<style scoped src="~/assets/css/fire-strip.css"></style>
<style scoped src="./GuildVfxLayer.css"></style>
