<template>
  <!--
    A saída para a cidade é o próprio chão do salão: a câmera dá um passo atrás enquanto o ponteiro está nele. A área
    desfaz o passo atrás em si mesma, para não fugir debaixo do ponteiro.
  -->
  <div class="city-floor" :class="{ 'is-holding': peeking }">
    <GuildSceneSpace>
      <button
        class="city-floor-hit"
        type="button"
        :style="{ clipPath: CLIP }"
        aria-label="Sair para o mapa de Athenodora"
        :disabled="isTransitioning"
        @mouseenter="onEnter"
        @mouseleave="onLeave"
        @focus="onEnter"
        @blur="onLeave"
        @click="emit('click')"
      />
    </GuildSceneSpace>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onDeactivated, ref } from 'vue';
import { prefetchSceneRoute } from '~/composables/ui/useRoutePrefetch';
import GuildSceneSpace from './GuildSceneSpace.vue';

defineProps<{ isTransitioning?: boolean }>();
const emit = defineEmits<{
  (event: 'peek', on: boolean): void;
  (event: 'update-tooltip', message: string | null): void;
  (event: 'click'): void;
}>();

/** O piso livre, em frações da pintura: entre o arco do mural, o salão do fundo, o balcão e as mesas. */
const FLOOR = [
  [0.31, 0.71],
  [0.41, 0.665],
  [0.565, 0.665],
  [0.6, 0.73],
  [0.68, 0.9],
  [0.27, 0.9],
] as const;
const CLIP = `polygon(${FLOOR.map(([x, y]) => `${x * 100}% ${y * 100}%`).join(', ')})`;

// passar o mouse de raspão pelo chão não mexe na câmera
const ENTER_MS = 220;
const LEAVE_MS = 120;
const peeking = ref(false);
let timer: ReturnType<typeof setTimeout> | null = null;

function set(on: boolean) {
  if (peeking.value === on) return;
  peeking.value = on;
  emit('peek', on);
  if (!on) return;
  prefetchSceneRoute('/city');
  emit('update-tooltip', 'Sair para Athenodora');
}

function schedule(on: boolean, delay: number) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => set(on), delay);
}

const onEnter = () => schedule(true, ENTER_MS);
function onLeave() {
  // a dica sai na hora: depois do atraso apagaria a de quem o ponteiro achou em seguida
  if (peeking.value) emit('update-tooltip', null);
  schedule(false, LEAVE_MS);
}

function reset() {
  if (timer) clearTimeout(timer);
  set(false);
}

onDeactivated(reset);
onBeforeUnmount(reset);
</script>

<style scoped>
.city-floor {
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
  transform-origin: var(--camera-origin);
  transition: transform 0.45s cubic-bezier(0.22, 1, 0.36, 1);
}

.city-floor.is-holding {
  transform: scale(calc(1 / var(--step-back)));
}

.city-floor-hit {
  position: absolute;
  inset: 0;
  border: 0;
  padding: 0;
  background: transparent;
  cursor: pointer;
  pointer-events: auto;
  -webkit-tap-highlight-color: transparent;
}

.city-floor-hit:disabled {
  cursor: default;
}

@media (prefers-reduced-motion: reduce) {
  .city-floor {
    transition: none;
  }
}
</style>
