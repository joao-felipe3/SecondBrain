<template>
  <div
    v-day-sortable="sortable"
    class="tray"
    data-zone="tray"
    role="list"
    aria-label="Missões para distribuir"
    @wheel="onWheel"
  >
    <HeldHeavyLine class="held" short :light="light" />
    <p v-if="!chips.length" class="empty">Todas as missões do dia já têm janela.</p>
    <button
      v-for="chip in chips"
      :key="chip.id"
      type="button"
      class="chip"
      :class="{ 'is-selected': selected === chip.id }"
      role="listitem"
      :data-chip="chip.id"
      :aria-pressed="selected === chip.id"
      :title="
        chip.lockedBy
          ? `${chip.name}: disponível após ${chip.lockedBy}.`
          : `${chip.name} (${chip.minutes} min). Arraste para uma janela, ou toque e depois toque na janela.`
      "
      @click="$emit('select', chip.id)"
    >
      <span v-if="chip.lockedBy" class="chip-lock" aria-label="bloqueada">🔒</span>
      <span class="chip-name">{{ chip.name }}</span>
      <span class="chip-min">{{ chip.minutes }}min</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import type { DayChip } from '~/composables/utils/dayAllocation';
import type { LightDayView } from '~/composables/utils/effort';
import HeldHeavyLine from '~/features/durability/components/HeldHeavyLine.vue';
import { vDaySortable, type DaySortableOptions } from '~/features/day/composables/vDaySortable';

defineProps<{
  chips: DayChip[];
  selected: string | null;
  sortable: DaySortableOptions;
  light?: LightDayView | null;
}>();
defineEmits<{ (e: 'select', id: string): void }>();

/** A roda do mouse corre a bandeja de lado (não há barra de rolagem: a bandeja é um rolo de pergaminho). */
function onWheel(event: WheelEvent) {
  const el = event.currentTarget as HTMLElement;
  if (el.scrollWidth <= el.clientWidth) return;
  event.preventDefault();
  el.scrollLeft += event.deltaY || event.deltaX;
}
</script>

<style scoped>
.tray {
  display: flex;
  align-items: center;
  gap: 0.4cqw;
  overflow-x: auto;
  overflow-y: hidden;
  padding: 0 1.2cqw;
  box-sizing: border-box;
  /* sem a barra nativa (branca, fora do cenário); as pontas esmaecem como o rolo que se enrola */
  scrollbar-width: none;
  -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 4%, #000 94%, transparent 100%);
  mask-image: linear-gradient(90deg, transparent 0, #000 4%, #000 94%, transparent 100%);
}
.tray::-webkit-scrollbar {
  display: none;
}
.empty {
  margin: 0 auto;
  font-size: max(11px, 0.88cqw);
  font-weight: 600;
  text-align: center;
  color: #35190a;
  text-shadow: 0 1px 0 rgba(255, 238, 200, 0.7);
}
.chip {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 0.35cqw;
  max-width: 14cqw;
  position: relative;
  padding: 0.2cqw 0.5cqw 0.2cqw 0.85cqw;
  border: 1px solid #4a2a0c;
  border-radius: 0.2cqw 0.45cqw 0.45cqw 0.2cqw;
  /* etiqueta de madeira pendurada num prego */
  background: linear-gradient(180deg, #d9a959, #b27a30);
  box-shadow:
    0 0.15cqw 0.25cqw rgba(30, 10, 0, 0.55),
    inset 0 1px 0 rgba(255, 232, 170, 0.55);
  color: #2a1204;
  font-size: max(10px, 0.8cqw);
  cursor: grab;
}
/* o prego da etiqueta */
.chip::before {
  content: '';
  position: absolute;
  left: 0.3cqw;
  top: 50%;
  width: 0.25cqw;
  height: 0.25cqw;
  transform: translateY(-50%);
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #f1d58f, #5a3510);
}
.chip.is-selected {
  background: linear-gradient(180deg, #fde68a, #e0b030);
  outline: 2px solid #8a5a10;
}
.held {
  flex: none;
  border: 0;
  background: none;
  color: #35190a;
  font: inherit;
  font-size: max(10px, 0.72cqw);
  white-space: nowrap;
  cursor: pointer;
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
