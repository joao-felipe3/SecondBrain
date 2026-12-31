<template>
  <!-- Mapa da campanha (só no /hero-lab, Project/adr/020-phase-10-pixel-art-direction.md): a trilha andada, o herói e a névoa do que
       ainda não abriu. A arte sai de `scripts/action-sprites/campaign_map.py`. -->
  <div ref="frameEl" class="campaign-frame">
    <div
      class="campaign-map"
      :class="{ 'is-smooth': !Number.isInteger(zoom) }"
      role="img"
      :aria-label="summary"
      :style="{ '--z': `${zoom}px` }"
    >
      <svg class="campaign-trail" :viewBox="`0 0 ${MAP.width} ${MAP.height}`" aria-hidden="true">
        <template v-for="dot in walkedDots" :key="dot.step">
          <rect :x="dot.x - 2" :y="dot.y - 2" width="5" height="5" fill="#5c301e" />
          <rect :x="dot.x - 1" :y="dot.y - 1" width="3" height="3" fill="#ffd66e" />
        </template>
      </svg>
      <span
        v-for="place in REGIONS.slice(1)"
        :key="place.id"
        class="campaign-fog"
        :class="{ 'is-clear': isOpen(place) }"
        :style="{ backgroundImage: `url(/sprites/map/nevoa-${place.id}.webp)` }"
      />
      <span
        v-for="(place, i) in REGIONS"
        :key="place.id"
        class="campaign-mark"
        :class="{ 'is-open': isOpen(place) }"
        :style="{ '--x': place.mark[0], '--y': place.mark[1], '--column': i }"
      />
      <span v-if="tag" class="campaign-tag" :style="{ '--x': here.x, '--y': here.y }">
        {{ tag }}
      </span>
      <span
        class="campaign-hero"
        :style="{
          '--x': here.x,
          '--y': here.y,
          backgroundImage: `url(/sprites/map/medalhao-${hero}.webp)`,
        }"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { REGIONS, ROUTE, type CampaignRegion } from '~/features/hero/composables/campaignRoute';

const MAP = { width: 480, height: 272 };
/** o herói anda 2 px de arte a cada passo */
const STEP_MS = 33;

/** `region` é a última região aberta, onde o herói está; `hero` é a pasta dele, para o rosto do medalhão */
const props = withDefaults(
  defineProps<{ region?: number; hero?: string; maxZoom?: number; fill?: boolean; tag?: string }>(),
  { region: 0, hero: 'aprendiz-pl', maxZoom: 3, fill: false, tag: '' },
);

const current = computed(() => REGIONS[props.region] ?? REGIONS[0]!);
const isOpen = (region: CampaignRegion) => REGIONS.indexOf(region) <= REGIONS.indexOf(current.value);
const summary = computed(
  () =>
    `Mapa da campanha: você está em ${current.value.label}. Regiões abertas: ${REGIONS.filter(isOpen)
      .map((r) => r.label)
      .join(', ')}.`,
);

const at = ref(ROUTE.stops[REGIONS.indexOf(current.value)]!);
const here = computed(() => ROUTE.steps[at.value]!);
const walkedDots = computed(() => ROUTE.dots.filter((dot) => dot.step <= at.value));

let walk: ReturnType<typeof setInterval> | undefined;
watch(current, (region) => {
  clearInterval(walk);
  const goal = ROUTE.stops[REGIONS.indexOf(region)]!;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
    at.value = goal;
    return;
  }
  walk = setInterval(() => {
    if (at.value === goal) clearInterval(walk);
    else at.value += Math.sign(goal - at.value);
  }, STEP_MS);
});

const frameEl = ref<HTMLElement | null>(null);
const frameWidth = ref(0);
// só ampliação inteira: com 1,5× os pixels saem de tamanhos diferentes
// com `fill`, o mapa ocupa a largura da moldura, mesmo que a ampliação não seja inteira
const zoom = computed(() => {
  if (props.fill && frameWidth.value > 0) {
    return Math.min(props.maxZoom, frameWidth.value / MAP.width);
  }
  return Math.min(props.maxZoom, Math.max(1, Math.floor(frameWidth.value / MAP.width)));
});
let resize: ResizeObserver | null = null;
function fit() {
  frameWidth.value = frameEl.value?.clientWidth ?? 0;
}
onMounted(() => {
  fit();
  if (typeof ResizeObserver !== 'undefined' && frameEl.value) {
    resize = new ResizeObserver(fit);
    resize.observe(frameEl.value);
  }
});
onBeforeUnmount(() => {
  resize?.disconnect();
  clearInterval(walk);
});
</script>

<style scoped>
.campaign-frame {
  overflow-x: auto;
}
.campaign-map {
  position: relative;
  width: calc(var(--z) * 480);
  height: calc(var(--z) * 272);
  background: url('/sprites/map/campanha.webp') 0 0 / 100% 100%;
  image-rendering: pixelated;
}
/* fora da ampliação inteira, o vizinho mais próximo serrilha os traços */
.campaign-map.is-smooth,
.campaign-map.is-smooth * {
  image-rendering: auto;
}
.campaign-trail,
.campaign-fog {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.campaign-trail {
  shape-rendering: crispEdges;
}
.campaign-fog {
  background-size: 100% 100%;
  image-rendering: pixelated;
  transition: opacity 2.4s steps(8);
}
.campaign-fog.is-clear {
  opacity: 0;
}
/* `--x` e `--y` são onde a base do marco, ou a ponta do medalhão, toca o chão */
.campaign-mark {
  position: absolute;
  left: calc(var(--z) * (var(--x) - 24));
  top: calc(var(--z) * (var(--y) - 43));
  width: calc(var(--z) * 48);
  height: calc(var(--z) * 48);
  background: url('/sprites/map/marcos.webp') calc(var(--z) * -48 * var(--column)) calc(var(--z) * -48) /
    calc(var(--z) * 240) calc(var(--z) * 96);
  image-rendering: pixelated;
}
.campaign-mark.is-open {
  background-position-y: 0;
}
.campaign-tag {
  position: absolute;
  z-index: 1;
  left: calc(var(--z) * var(--x));
  top: calc(var(--z) * (var(--y) - 62));
  padding: 2px 9px;
  border: 1.5px solid #ffd27a;
  border-radius: 6px;
  background: #7a2418;
  color: #fff2d3;
  font-size: 0.68rem;
  font-weight: 700;
  white-space: nowrap;
  transform: translateX(-50%);
}
.campaign-hero {
  position: absolute;
  left: calc(var(--z) * (var(--x) - 17));
  top: calc(var(--z) * (var(--y) - 43));
  width: calc(var(--z) * 35);
  height: calc(var(--z) * 44);
  background-size: 100% 100%;
  image-rendering: pixelated;
}
@media (prefers-reduced-motion: reduce) {
  .campaign-fog {
    transition: none;
  }
}
</style>
