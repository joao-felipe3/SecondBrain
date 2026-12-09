<template>
  <div class="timeline">
    <div class="ruler" aria-hidden="true">
      <span v-for="tick in ticks" :key="tick.minute" class="tick" :style="{ left: `${tick.left}%` }">
        {{ tick.label }}
      </span>
    </div>

    <div class="track">
      <!-- a rotina: o que já está comprometido -->
      <div
        v-for="segment in budget.fixed"
        :key="`${segment.blockId}-${segment.start}`"
        class="fixed"
        :class="`kind-${segment.kind}`"
        :style="spanStyle(segment.start, segment.end)"
        :title="`${segment.name} · ${clock(segment.start)}–${clock(segment.end)}`"
      >
        <span class="fixed-name">{{ segment.name }}</span>
      </div>

      <!-- as janelas livres: onde as missões entram -->
      <div
        v-for="(window, index) in budget.windows"
        :key="`w-${window.start}`"
        class="window"
        :class="{
          'is-manager': window.fit === 'manager',
          'is-over': dragOver === index,
          'is-target': selected !== null,
        }"
        :style="spanStyle(window.start, window.end)"
        role="button"
        tabindex="0"
        :aria-label="`Janela livre das ${clock(window.start)} às ${clock(window.end)}, ${window.minutes} minutos`"
        @dragover.prevent="$emit('drag-over', index)"
        @dragleave="$emit('drag-over', null)"
        @drop.prevent="onDrop($event, index)"
        @click="$emit('pick-window', index)"
        @keydown.enter.prevent="$emit('pick-window', index)"
      >
        <span class="window-head"
          >{{ clock(window.start) }} · {{ used(index) }}/{{ window.minutes }} min</span
        >
        <button
          v-for="chip in chipsIn(index)"
          :key="chip.id"
          type="button"
          class="placed"
          :title="`${chip.name} (${chip.minutes} min). Toque para tirar da janela.`"
          draggable="true"
          @dragstart="onDragStart($event, chip.id)"
          @click.stop="$emit('unassign', chip.id)"
        >
          {{ chip.name }}
        </button>
      </div>

      <!-- as âncoras -->
      <button
        v-for="anchor in anchors"
        :key="anchor.blockId"
        type="button"
        class="anchor"
        :class="`is-${anchor.status}`"
        :style="{ left: `${leftOf(anchor.start)}%` }"
        :disabled="anchor.status === 'done'"
        :title="anchorTitle(anchor)"
        :aria-label="anchorTitle(anchor)"
        @click="$emit('complete-anchor', anchor.blockId)"
      >
        ◆
      </button>
    </div>

    <ul v-if="anchors.length" class="anchor-list" aria-label="Âncoras do dia">
      <li
        v-for="anchor in anchors"
        :key="anchor.blockId"
        class="anchor-item"
        :class="`is-${anchor.status}`"
      >
        <span>{{ clock(anchor.start) }} {{ anchor.name }}</span>
        <span class="anchor-state">{{ STATUS_LABEL[anchor.status] }}</span>
        <span v-if="anchor.substitute" class="anchor-sub">
          Sugestão: use “{{ anchor.substitute.name }}” ({{ clock(anchor.substitute.start) }})
        </span>
        <span v-for="task in anchor.stack" :key="task.id" class="anchor-task">{{ task.name }}</span>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { clock, type DayChip } from '~/composables/utils/dayAllocation';
import type { AnchorDayItem, DayBudgetView } from '~/features/day/composables/useDay';

const props = defineProps<{
  budget: DayBudgetView;
  anchors: AnchorDayItem[];
  chipsIn: (index: number) => DayChip[];
  used: (index: number) => number;
  selected: string | null;
  dragOver: number | null;
}>();
const emit = defineEmits<{
  (e: 'drop-chip', chipId: string, index: number): void;
  (e: 'pick-window', index: number): void;
  (e: 'unassign', chipId: string): void;
  (e: 'complete-anchor', blockId: string): void;
  (e: 'drag-over', index: number | null): void;
}>();

const STATUS_LABEL: Record<AnchorDayItem['status'], string> = {
  upcoming: 'em breve',
  due: 'agora',
  done: 'feita',
  unregistered: 'não registrada',
};

const span = computed(() => Math.max(60, props.budget.bedMinute - props.budget.wakeMinute));
const leftOf = (minute: number) =>
  Math.min(100, Math.max(0, ((minute - props.budget.wakeMinute) / span.value) * 100));
function spanStyle(start: number, end: number) {
  const left = leftOf(start);
  return { left: `${left}%`, width: `${Math.max(0.5, leftOf(end) - left)}%` };
}

/** Uma marca de hora cheia a cada 3 h dentro do dia acordado. */
const ticks = computed(() => {
  const list: Array<{ minute: number; left: number; label: string }> = [];
  const first = Math.ceil(props.budget.wakeMinute / 180) * 180;
  for (let m = first; m <= props.budget.bedMinute; m += 180) {
    list.push({ minute: m, left: leftOf(m), label: `${Math.floor((m % 1440) / 60)}h` });
  }
  return list;
});

const anchorTitle = (anchor: AnchorDayItem) =>
  `${anchor.name}, ${clock(anchor.start)}: ${STATUS_LABEL[anchor.status]}${
    anchor.status === 'done' ? '' : '. Toque para registrar que aconteceu.'
  }`;

function onDragStart(event: DragEvent, chipId: string) {
  event.dataTransfer?.setData('text/plain', chipId);
}
function onDrop(event: DragEvent, index: number) {
  const id = event.dataTransfer?.getData('text/plain');
  emit('drag-over', null);
  if (id) emit('drop-chip', id, index);
}
</script>

<style scoped>
.timeline {
  display: flex;
  flex-direction: column;
  gap: 0.4cqw;
  height: 100%;
  font-size: max(10px, 0.8cqw);
}
.ruler {
  position: relative;
  height: 1.1cqw;
  color: #6a4520;
}
.tick {
  position: absolute;
  transform: translateX(-50%);
}
.track {
  position: relative;
  flex: 1 1 auto;
  min-height: 7cqw;
  border-radius: 0.3cqw;
  background: rgba(120, 80, 30, 0.12);
  box-shadow: inset 0 0 0 1px rgba(90, 55, 20, 0.35);
}
.fixed {
  position: absolute;
  top: 0;
  bottom: 0;
  overflow: hidden;
  padding: 0.15cqw 0.25cqw;
  background: rgba(110, 90, 70, 0.42);
  border-left: 1px solid rgba(70, 45, 20, 0.5);
  color: #3d1f08;
}
.fixed.kind-sleep {
  background: rgba(60, 60, 110, 0.35);
}
.fixed.kind-meal {
  background: rgba(150, 110, 40, 0.42);
}
.fixed-name {
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: max(9px, 0.7cqw);
}
.window {
  position: absolute;
  top: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;
  gap: 0.2cqw;
  overflow: hidden;
  padding: 0.2cqw 0.25cqw;
  border: 1.5px dashed rgba(90, 55, 20, 0.7);
  border-radius: 0.3cqw;
  background: rgba(255, 240, 200, 0.55);
  cursor: pointer;
}
.window.is-manager {
  border-style: dotted;
  background: rgba(255, 240, 200, 0.35);
}
.window.is-over,
.window.is-target:hover,
.window:focus-visible {
  background: rgba(253, 224, 71, 0.45);
  outline: none;
}
.window-head {
  font-size: max(9px, 0.65cqw);
  color: #6a4520;
  white-space: nowrap;
}
.placed {
  padding: 0.15cqw 0.3cqw;
  border: 1px solid #5a3510;
  border-radius: 0.25cqw;
  background: #c8923a;
  color: #2a1204;
  font-size: max(9px, 0.7cqw);
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: grab;
}
.anchor {
  position: absolute;
  bottom: -0.5cqw;
  transform: translateX(-50%);
  padding: 0;
  border: 0;
  background: none;
  font-size: 1.2cqw;
  line-height: 1;
  color: #8a5a10;
  cursor: pointer;
  text-shadow: 0 1px 0 rgba(255, 240, 200, 0.8);
}
.anchor.is-done {
  color: #3b7a2a;
  cursor: default;
}
.anchor.is-unregistered {
  color: #9b9185;
}
.anchor.is-due {
  color: #c0392b;
}
.anchor-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25cqw 0.8cqw;
  margin: 0;
  padding: 0;
  list-style: none;
}
.anchor-item {
  display: flex;
  flex-wrap: wrap;
  gap: 0 0.4cqw;
  font-size: max(9px, 0.7cqw);
}
.anchor-state {
  font-style: italic;
  color: #6a4520;
}
.anchor-item.is-done .anchor-state {
  color: #3b7a2a;
}
.anchor-sub {
  color: #8a5a10;
}
.anchor-task {
  padding: 0 0.3cqw;
  border-radius: 0.2cqw;
  background: rgba(90, 55, 20, 0.15);
}
</style>
