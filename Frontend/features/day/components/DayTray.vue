<template>
  <div class="tray" role="list" aria-label="Missões para distribuir">
    <p v-if="!chips.length" class="empty">Todas as missões do dia já têm janela.</p>
    <button
      v-for="chip in chips"
      :key="chip.id"
      type="button"
      class="chip"
      :class="{ 'is-selected': selected === chip.id }"
      role="listitem"
      draggable="true"
      :aria-pressed="selected === chip.id"
      :title="`${chip.name} (${chip.minutes} min). Arraste para uma janela, ou toque e depois toque na janela.`"
      @dragstart="onDragStart($event, chip.id)"
      @click="$emit('select', chip.id)"
    >
      <span class="chip-name">{{ chip.name }}</span>
      <span class="chip-min">{{ chip.minutes }}min</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import type { DayChip } from '~/composables/utils/dayAllocation';

defineProps<{ chips: DayChip[]; selected: string | null }>();
defineEmits<{ (e: 'select', id: string): void }>();

function onDragStart(event: DragEvent, id: string) {
  event.dataTransfer?.setData('text/plain', id);
}
</script>

<style scoped>
.tray {
  display: flex;
  align-items: center;
  gap: 0.4cqw;
  overflow-x: auto;
  overflow-y: hidden;
  padding: 0 1.6cqw;
  box-sizing: border-box;
}
.empty {
  margin: 0 auto;
  font-size: max(10px, 0.8cqw);
  font-style: italic;
  color: #6a4520;
}
.chip {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 0.35cqw;
  max-width: 14cqw;
  padding: 0.2cqw 0.5cqw;
  border: 1px solid #5a3510;
  border-radius: 0.3cqw;
  background: #c8923a;
  color: #2a1204;
  font-size: max(10px, 0.8cqw);
  cursor: grab;
}
.chip.is-selected {
  background: #fde047;
  outline: 2px solid #8a5a10;
}
.chip-name {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.chip-min {
  font-size: max(9px, 0.65cqw);
  opacity: 0.75;
}
</style>
