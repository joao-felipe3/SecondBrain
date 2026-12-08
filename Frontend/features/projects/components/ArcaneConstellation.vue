<template>
  <div class="sky" aria-hidden="true" data-testid="arcane-sky">
    <canvas v-show="available" ref="canvas" class="sky-canvas" />
    <!-- véu no meio, para o texto continuar legível por cima das luzes -->
    <span class="sky-veil" />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { createSkyRenderer, type SkyRenderer } from '~/features/projects/utils/constellationRenderer';
import type { SkyState } from '~/features/projects/utils/constellationScene';

const props = defineProps<{ state: SkyState; still?: boolean }>();

const canvas = ref<HTMLCanvasElement | null>(null);
const available = ref(true);
let renderer: SkyRenderer | null = null;
let observer: ResizeObserver | null = null;
let host: HTMLElement | null = null;

// o canvas não recebe cliques: o mouse é lido no diálogo inteiro
function onPointer(event: PointerEvent) {
  const box = host?.getBoundingClientRect();
  if (!box?.width || !box.height) return;
  renderer?.setPointer(
    ((event.clientX - box.left) / box.width) * 2 - 1,
    ((event.clientY - box.top) / box.height) * 2 - 1,
  );
}

onMounted(() => {
  const el = canvas.value;
  if (!el) return;
  renderer = createSkyRenderer(el, {
    still: props.still,
    onLost: () => (available.value = false),
  });
  if (!renderer) {
    available.value = false;
    return;
  }
  renderer.setState(props.state);
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(() => renderer?.resize());
    observer.observe(el);
  }
  host = el.closest<HTMLElement>('.v-card') ?? el.parentElement;
  host?.addEventListener('pointermove', onPointer);
});

watch(
  () => props.state,
  (state) => renderer?.setState(state),
  { deep: true },
);

watch(
  () => props.still,
  (still) => renderer?.setStill(!!still),
);

onBeforeUnmount(() => {
  observer?.disconnect();
  host?.removeEventListener('pointermove', onPointer);
  renderer?.destroy();
  renderer = null;
});
</script>

<style scoped>
.sky {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}
.sky-canvas {
  display: block;
  width: 100%;
  height: 100%;
}
.sky-veil {
  position: absolute;
  inset: 0;
  background: radial-gradient(ellipse 46% 60% at 50% 50%, rgba(10, 6, 30, 0.55), transparent 100%);
}
</style>
