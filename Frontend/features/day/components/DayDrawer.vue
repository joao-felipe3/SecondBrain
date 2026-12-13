<template>
  <div class="day-drawer" :style="boxStyle">
    <img
      class="drawer-open-img"
      :class="{ 'is-open': hot }"
      :src="openUrl"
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
      @pointerenter="hot = true"
      @pointerleave="hot = false"
      @focus="hot = true"
      @blur="hot = false"
    />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { DAY_DRAWER_BOX, dayBoxStyle, daySpriteUrl } from '~/features/day/composables/useDayScene';

defineEmits<{ (e: 'open'): void }>();

const hot = ref(false);
const boxStyle = dayBoxStyle(DAY_DRAWER_BOX);
const openUrl = daySpriteUrl('desk-drawer-open');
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
  transform: translate(1.2%, -0.8%) scale(0.985);
  transition:
    opacity 220ms ease,
    transform 260ms cubic-bezier(0.22, 1, 0.36, 1);
  pointer-events: none;
  user-select: none;
}

.drawer-open-img.is-open {
  opacity: 1;
  transform: translate(0, 0) scale(1);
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
