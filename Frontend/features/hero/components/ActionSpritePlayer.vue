<template>
  <div
    ref="rootEl"
    class="action-sprite-player"
    :class="{ 'is-flipped': flip, 'is-pixel': resolvedManifest?.pixel }"
    :style="rootStyle"
  >
    <div v-if="activeSpec && !useFallback" class="sprite-stack" :style="stackStyle">
      <!-- a capa fica atrás do corpo; o tier e a arma vão por cima (cada camada é uma folha com os mesmos quadros) -->
      <div
        v-for="layer in behindLayers"
        :key="layer.id"
        class="gear-layer"
        :data-layer="layer.id"
        :style="layer.style"
      />
      <div class="sprite-viewport" role="img" :aria-label="`${action} sprite`" :style="viewportStyle" />
      <div
        v-for="layer in frontLayers"
        :key="layer.id"
        class="gear-layer"
        :data-layer="layer.id"
        :style="layer.style"
      />
    </div>

    <div v-else class="sprite-fallback">
      <slot name="fallback">
        <HeroAvatar v-if="fallbackMode === 'hero'" :level="level" :equipped="equipped" />
        <span v-else class="fallback-emoji" aria-hidden="true">{{ fallbackEmoji }}</span>
      </slot>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import HeroAvatar from '~/features/hero/components/HeroAvatar.vue';
import { tierForLevel } from '~/features/hero/composables/useHeroAvatar';

export interface SpriteActionSpec {
  sheet: string;
  frames: number;
  fps: number;
  loop: boolean;
  /** folha com os mesmos quadros, desenhada por cima do corpo (um acessório posto) */
  over?: string;
}

export interface SpriteManifest {
  version: number;
  actorId: string;
  frameSize: number;
  layers?: string[];
  /** camadas de equipamento (`tier-veterano`, `arma-espada-curta`, `capa-manto-azul`): o endereço do manifesto de cada */
  gear?: Record<string, string>;
  actions: Record<string, SpriteActionSpec>;
  /** corpo parado no quadro, em px do quadro: `x` o meio, `y` a linha dos pés (gravado por bounds.py) */
  anchor?: { x: number; y: number; width: number; height: number };
  /** pixel art: folha sem perda, ampliada sem suavizar */
  pixel?: boolean;
}

const props = withDefaults(
  defineProps<{
    manifestUrl?: string;
    manifest?: SpriteManifest | null;
    action?: string;
    pendingArt?: boolean;
    size?: number;
    /** altura do corpo parado na tela; com ela o ator é escalado pelo `anchor` e os pés ficam na base da caixa */
    height?: number;
    /** pixel art: amplia o quadro por este inteiro (×2, ×3…) e põe os pés na base da caixa, como `height` */
    zoom?: number;
    /** espelha o ator (o inimigo olha para o herói) */
    flip?: boolean;
    level?: number;
    equipped?: Record<string, string | null>;
    fallbackMode?: 'hero' | 'emoji';
    fallbackEmoji?: string;
    /** toca mesmo com a redução de movimento do sistema (bancada de teste) */
    forceMotion?: boolean;
    /** sem a arma na mão (na colheita o herói não segura a espada) */
    unarmed?: boolean;
  }>(),
  {
    manifestUrl: '',
    manifest: null,
    action: 'idle',
    pendingArt: false,
    size: 96,
    height: 0,
    zoom: 0,
    flip: false,
    level: 1,
    equipped: () => ({}),
    fallbackMode: 'hero',
    fallbackEmoji: '⚔️',
    forceMotion: false,
    unarmed: false,
  },
);

const rootEl = ref<HTMLElement | null>(null);
const loadedManifest = ref<SpriteManifest | null>(props.manifest ?? null);
const loadFailed = ref(false);
const frameIndex = ref(0);
const isVisible = ref(true);
const reducedMotion = ref(false);
let timer: ReturnType<typeof setInterval> | null = null;
let observer: IntersectionObserver | null = null;

const resolvedManifest = computed(() => props.manifest ?? loadedManifest.value);

const activeSpec = computed<SpriteActionSpec | null>(() => {
  const m = resolvedManifest.value;
  if (!m) return null;
  return m.actions[props.action] ?? m.actions.idle ?? null;
});

const useFallback = computed(() => props.pendingArt || loadFailed.value || !activeSpec.value);

// Camadas de equipamento que valem agora: o tier do nível, a arma (a de treino quando nada está equipado), a capa e o chapéu.
// Só entram as que o manifesto do corpo conhece; o resto (item sem arte 3D) simplesmente não aparece.
const wantedGear = computed(() => {
  const gear = resolvedManifest.value?.gear;
  if (!gear) return { behind: [] as string[], front: [] as string[] };
  const known = (id: string | null | undefined) => (id && gear[id] ? [id] : []);
  const capa = props.equipped?.capa;
  const arma = props.equipped?.arma;
  const cabeca = props.equipped?.cabeca;
  return {
    behind: known(capa ? `capa-${capa}` : null),
    front: [
      ...known(`tier-${tierForLevel(props.level).id}`),
      ...known(cabeca ? `cabeca-${cabeca}` : null),
      ...(props.unarmed ? [] : known(arma ? `arma-${arma}` : 'arma-treino')),
    ],
  };
});

const gearManifests = ref<Record<string, SpriteManifest>>({});

async function fetchGear() {
  const gear = resolvedManifest.value?.gear ?? {};
  const ids = [...wantedGear.value.behind, ...wantedGear.value.front];
  for (const id of ids) {
    const url = gear[id];
    if (!url || gearManifests.value[url]) continue;
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error('gear manifest not found');
      gearManifests.value = { ...gearManifests.value, [url]: (await res.json()) as SpriteManifest };
    } catch {
      // camada sem folha: o herói aparece sem ela
    }
  }
}

function gearStyle(id: string): Record<string, string> | null {
  const url = resolvedManifest.value?.gear?.[id];
  const spec = url
    ? (gearManifests.value[url]?.actions[props.action] ?? gearManifests.value[url]?.actions.idle)
    : null;
  if (!spec) return null;
  return frameStyle(spec);
}

const toLayers = (ids: string[]) =>
  ids.flatMap((id) => {
    const style = gearStyle(id);
    return style ? [{ id, style }] : [];
  });
const behindLayers = computed(() => toLayers(wantedGear.value.behind));
const frontLayers = computed(() => toLayers(wantedGear.value.front));

watch(wantedGear, () => void fetchGear(), { deep: true });

// Com `height` (ou `zoom`) e um `anchor` no manifesto, o ator ocupa na tela só o corpo parado (a margem do quadro
// fica de fora) e o que passa dele (golpe, queda) sai da caixa sem corte. Sem eles, o quadro inteiro cabe em `size`.
const anchor = computed(() =>
  props.height > 0 || props.zoom > 0 ? (resolvedManifest.value?.anchor ?? null) : null,
);
const scale = computed(() => {
  const m = resolvedManifest.value;
  const a = anchor.value;
  if (a && m) return props.zoom > 0 ? props.zoom : props.height / a.height;
  return m ? props.size / m.frameSize : 1;
});
const framePx = computed(() => {
  const m = resolvedManifest.value;
  return m ? m.frameSize * scale.value : props.size;
});

const rootStyle = computed<Record<string, string>>(() => {
  const a = anchor.value;
  if (!a) return { width: `${props.size}px`, height: `${props.size}px` };
  return { width: `${a.width * scale.value}px`, height: `${a.height * scale.value}px` };
});

const stackStyle = computed((): Record<string, string> => {
  const px = framePx.value;
  const a = anchor.value;
  if (!a) return { width: `${px}px`, height: `${px}px` };
  const k = scale.value;
  return {
    position: 'absolute',
    width: `${px}px`,
    height: `${px}px`,
    left: `${(a.width / 2 - a.x) * k}px`,
    top: `${(a.height - a.y) * k}px`,
  };
});

function frameStyle(spec: SpriteActionSpec): Record<string, string> {
  const px = framePx.value;
  const xOffset = -(frameIndex.value * px);
  return {
    width: `${px}px`,
    height: `${px}px`,
    backgroundImage: spec.over ? `url(${spec.over}), url(${spec.sheet})` : `url(${spec.sheet})`,
    backgroundRepeat: 'no-repeat',
    backgroundSize: `${spec.frames * px}px ${px}px`,
    backgroundPosition: `${xOffset}px 0px`,
  };
}

const viewportStyle = computed(() => (activeSpec.value ? frameStyle(activeSpec.value) : {}));

function stopLoop() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

function startLoop() {
  stopLoop();
  const spec = activeSpec.value;
  const still = reducedMotion.value && !props.forceMotion;
  if (!spec || useFallback.value || !isVisible.value || still) {
    // parado, a ação que toca uma vez mostra como termina (o monstro caído), não como começa
    frameIndex.value = spec && still && !spec.loop ? spec.frames - 1 : 0;
    return;
  }
  const intervalMs = Math.max(40, Math.round(1000 / Math.max(1, spec.fps)));
  timer = setInterval(() => {
    if (frameIndex.value + 1 >= spec.frames) {
      if (spec.loop) frameIndex.value = 0;
      else stopLoop();
    } else {
      frameIndex.value += 1;
    }
  }, intervalMs);
}

async function fetchManifest() {
  const url = props.manifestUrl;
  if (props.manifest || !url) return;
  loadFailed.value = false;
  loadedManifest.value = null;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('manifest not found');
    const manifest = (await res.json()) as SpriteManifest;
    // o endereço pode ter mudado enquanto a resposta vinha
    if (url === props.manifestUrl) loadedManifest.value = manifest;
  } catch {
    if (url === props.manifestUrl) loadFailed.value = true;
  }
}

watch(
  () => props.manifestUrl,
  () => void fetchManifest(),
);

// as folhas são grandes: trazidas de antemão, a primeira troca de ação não deixa o lutador invisível por um instante
watch(
  resolvedManifest,
  (manifest) => {
    if (typeof Image === 'undefined') return;
    for (const spec of Object.values(manifest?.actions ?? {})) new Image().src = spec.sheet;
  },
  { immediate: true },
);

watch([() => props.action, activeSpec, isVisible, reducedMotion, useFallback], () => {
  frameIndex.value = 0;
  startLoop();
});

onMounted(() => {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    reducedMotion.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  if (typeof IntersectionObserver !== 'undefined' && rootEl.value) {
    observer = new IntersectionObserver((entries) => {
      isVisible.value = entries[0]?.isIntersecting ?? true;
    });
    observer.observe(rootEl.value);
  }
  void fetchManifest().then(() => {
    startLoop();
    void fetchGear();
  });
});

onBeforeUnmount(() => {
  stopLoop();
  observer?.disconnect();
});
</script>

<style scoped>
.action-sprite-player {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  position: relative;
}
.action-sprite-player.is-pixel :deep(.sprite-viewport),
.action-sprite-player.is-pixel :deep(.gear-layer) {
  image-rendering: pixelated;
}
.action-sprite-player.is-flipped {
  transform: scaleX(-1);
}
.sprite-stack {
  position: relative;
  pointer-events: none;
}
.gear-layer {
  position: absolute;
  inset: 0;
}
.sprite-viewport {
  position: relative;
}
.sprite-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
}
.sprite-fallback :deep(.hero-avatar) {
  width: 100%;
  border-radius: 8px;
}
.fallback-emoji {
  font-size: 2.4rem;
}
</style>
