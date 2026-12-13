<template>
  <div class="day-drawer" :style="boxStyle">
    <img
      v-for="(src, idx) in frameUrls"
      :key="src"
      class="drawer-open-img"
      :class="{ 'is-open': frame === idx + 1 }"
      :src="src"
      alt=""
      aria-hidden="true"
      draggable="false"
    />
    <button
      type="button"
      class="drawer-hit"
      aria-label="Abrir Torre de Vigília"
      title="Torre de Vigília (Sinais & IA)"
      @click="$emit('open')"
      @pointerenter="setHot(true)"
      @pointerleave="setHot(false)"
      @focus="setHot(true)"
      @blur="setHot(false)"
    />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';
import { DAY_DRAWER_BOX, dayBoxStyle, daySpriteUrl } from '~/features/day/composables/useDayScene';

defineEmits<{ (e: 'open'): void }>();

const FRAME_COUNT = 6;
const FRAME_MS = 40;
const boxStyle = dayBoxStyle(DAY_DRAWER_BOX);
const frameUrls = Array.from({ length: FRAME_COUNT }, (_, i) =>
  daySpriteUrl(`desk-drawer-f${i + 1}`),
);

const frame = ref(0);
let timer: ReturnType<typeof setInterval> | null = null;

function stopTimer() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

function setHot(open: boolean) {
  const target = open ? FRAME_COUNT : 0;
  if (frame.value === target) {
    stopTimer();
    return;
  }
  stopTimer();
  const step = open ? 1 : -1;
  frame.value = Math.max(0, Math.min(FRAME_COUNT, frame.value + step));
  if (frame.value === target) return;
  timer = setInterval(() => {
    frame.value = Math.max(0, Math.min(FRAME_COUNT, frame.value + step));
    if (frame.value === target) stopTimer();
  }, FRAME_MS);
}

onBeforeUnmount(stopTimer);
</script>

<style scoped>
.day-drawer {
  position: absolute;
  pointer-events: none;
  z-index: 2;
}

.drawer-open-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0;
  pointer-events: none;
  user-select: none;
}

.drawer-open-img.is-open {
  opacity: 1;
}

.drawer-hit {
  position: absolute;
  left: 14%;
  top: 25%;
  width: 46%;
  height: 38%;
  pointer-events: auto;
  background: transparent;
  border: none;
  border-radius: 8px;
  cursor: pointer;
}

.drawer-hit:focus-visible {
  outline: 2px solid rgba(245, 196, 81, 0.85);
  outline-offset: 2px;
}
</style>
