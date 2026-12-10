<template>
  <div ref="rootEl" class="action-sprite-player" :style="{ width: `${size}px`, height: `${size}px` }">
    <div
      v-if="activeSpec && !useFallback"
      class="sprite-viewport"
      role="img"
      :aria-label="`${action} sprite`"
      :style="viewportStyle"
    >
      <div
        v-for="layer in equippedLayers"
        :key="layer"
        class="sprite-layer-badge"
        :data-layer="layer"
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

export interface SpriteActionSpec {
  sheet: string;
  frames: number;
  fps: number;
  loop: boolean;
}

export interface SpriteManifest {
  version: number;
  actorId: string;
  frameSize: number;
  layers?: string[];
  actions: Record<string, SpriteActionSpec>;
}

const props = withDefaults(
  defineProps<{
    manifestUrl?: string;
    manifest?: SpriteManifest | null;
    action?: string;
    pendingArt?: boolean;
    size?: number;
    level?: number;
    equipped?: Record<string, string | null>;
    fallbackMode?: 'hero' | 'emoji';
    fallbackEmoji?: string;
  }>(),
  {
    manifestUrl: '',
    manifest: null,
    action: 'idle',
    pendingArt: false,
    size: 96,
    level: 1,
    equipped: () => ({}),
    fallbackMode: 'hero',
    fallbackEmoji: '⚔️',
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

const useFallback = computed(
  () => props.pendingArt || loadFailed.value || !activeSpec.value,
);

const equippedLayers = computed(() =>
  Object.entries(props.equipped ?? {})
    .filter(([, v]) => Boolean(v))
    .map(([slot]) => slot),
);

const viewportStyle = computed(() => {
  const spec = activeSpec.value;
  if (!spec) return {};
  const frameSize = resolvedManifest.value?.frameSize || props.size;
  const xOffset = -(frameIndex.value * props.size);
  return {
    width: `${props.size}px`,
    height: `${props.size}px`,
    backgroundImage: `url(${spec.sheet})`,
    backgroundRepeat: 'no-repeat',
    backgroundSize: `${spec.frames * props.size}px ${props.size}px`,
    backgroundPosition: `${xOffset}px 0px`,
    imageRendering: frameSize <= 128 ? 'pixelated' : 'auto',
  } as Record<string, string>;
});

function stopLoop() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

function startLoop() {
  stopLoop();
  const spec = activeSpec.value;
  if (!spec || useFallback.value || !isVisible.value || reducedMotion.value) {
    frameIndex.value = 0;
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
  if (props.manifest || !props.manifestUrl) return;
  loadFailed.value = false;
  try {
    const res = await fetch(props.manifestUrl);
    if (!res.ok) throw new Error('manifest not found');
    loadedManifest.value = (await res.json()) as SpriteManifest;
  } catch {
    loadFailed.value = true;
    loadedManifest.value = null;
  }
}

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
  void fetchManifest().then(startLoop);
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
.fallback-emoji {
  font-size: 2.4rem;
}
</style>
