<template>
  <!-- Semana: um dia por faixa, com as missões em fichas lado a lado (nomes inteiros, sem colunas estreitas) -->
  <div class="week" role="grid" :aria-label="`Semana: ${calendar.title.value}`">
    <section
      v-for="cell in calendar.cells.value"
      :key="cell.key"
      class="row"
      :class="{
        'is-today': cell.isToday,
        'is-selected': cell.key === calendar.selected.value,
        'is-drop': drag.overDay.value === cell.key,
      }"
      role="row"
      :data-day="cell.key"
      :aria-label="longDayLabel(cell.key)"
    >
      <button type="button" class="head" @click="onSelect(cell.key)">
        <span class="head-weekday">{{ WEEKDAYS[cell.weekday] }}</span>
        <span class="head-number">{{ cell.dayNumber }}</span>
      </button>

      <ul class="chips">
        <li v-for="item in calendar.itemsOf(cell.key)" :key="item.id" class="slot">
          <button
            type="button"
            class="chip"
            :class="[chipClass(item), { 'is-stamped': calendar.stamped.value.includes(item.id) }]"
            :style="{ '--mark': item.color || '#8e1408' }"
            :title="item.title"
            :disabled="isPlain(item)"
            @pointerdown="startDrag($event, item)"
            @click="onOpen(item)"
          >
            <span class="chip-icon" aria-hidden="true" />
            <span class="chip-title">{{ item.title }}</span>
          </button>
        </li>
        <li v-if="calendar.itemsOf(cell.key).length === 0" class="empty">Nada marcado</li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import {
  WEEKDAYS,
  longDayLabel,
  opensCard,
  type CalendarItem,
} from '~/features/calendar/composables/calendarDays';
import type { CalendarDrag } from '~/features/calendar/composables/useCalendarDrag';
import type { useCalendar } from '~/features/calendar/composables/useCalendar';

type Calendar = ReturnType<typeof useCalendar>;

const props = defineProps<{ calendar: Calendar; drag: CalendarDrag }>();
const emit = defineEmits<{
  (e: 'select', day: string): void;
  (e: 'open', item: CalendarItem): void;
}>();

const isTask = (item: CalendarItem) => item.kind === 'task' || item.kind === 'habit';
/** prazos de projeto e ondas só informam: não abrem cartão nem arrastam */
const isPlain = (item: CalendarItem) => !opensCard(item);

function chipClass(item: CalendarItem) {
  return [
    `kind-${item.kind}`,
    item.done ? 'is-done' : `is-${item.priority ?? 'low'}`,
    { 'is-habit': item.kind === 'habit' },
  ];
}

function onSelect(key: string) {
  if (props.drag.wasDrag()) return;
  emit('select', key);
}

function onOpen(item: CalendarItem) {
  if (props.drag.wasDrag()) return;
  emit('open', item);
}

function startDrag(event: PointerEvent, item: CalendarItem) {
  if (!isTask(item) || item.done) return;
  props.drag.begin(event, item.id, item.title);
}
</script>

<style scoped>
.week {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template-rows: repeat(7, minmax(0, 1fr));
  gap: 0.28cqw;
  color: #3a2410;
  font-family: var(--font-guild-title, 'Cinzel', serif);
}

.row {
  display: flex;
  min-width: 0;
  min-height: 0;
  border: 1px solid rgba(107, 58, 20, 0.3);
  border-radius: 0.3cqw;
  background: rgba(255, 236, 190, 0.2);
  transition:
    background 0.15s ease,
    box-shadow 0.15s ease;
}

.row.is-today {
  border: 2px solid #8e1408;
}

.row.is-selected {
  background: rgba(255, 244, 214, 0.6);
  box-shadow:
    inset 0 0 0 2px rgba(190, 120, 20, 0.85),
    0 0 0.8cqw rgba(255, 190, 80, 0.5);
}

.row.is-drop {
  background: rgba(255, 250, 225, 0.85);
  box-shadow:
    inset 0 0 0 2px #8e1408,
    0 0 1cqw rgba(142, 20, 8, 0.45);
}

.head {
  flex: 0 0 5.2cqw;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  border-right: 1px solid rgba(107, 58, 20, 0.4);
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.head:focus-visible {
  outline: 2px solid #8e1408;
  outline-offset: -2px;
}

.head-weekday {
  font-size: max(9px, 0.7cqw);
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #6b3a14;
}

.head-number {
  font-size: max(14px, 1.6cqw);
  font-weight: 700;
  line-height: 1.1;
}

.chips {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  margin: 0;
  padding: 0.3cqw 0.4cqw;
  list-style: none;
  display: flex;
  flex-wrap: wrap;
  align-content: flex-start;
  gap: 0.25cqw;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: rgba(107, 58, 20, 0.5) transparent;
}

.slot {
  display: flex;
  min-width: 0;
  max-width: calc(33.333% - 0.2cqw);
}

.empty {
  align-self: center;
  font-size: max(9px, 0.72cqw);
  font-style: italic;
  color: rgba(107, 58, 20, 0.45);
}

.chip {
  display: flex;
  align-items: center;
  gap: 0.3cqw;
  min-width: 0;
  max-width: 100%;
  padding: 0.2cqw 0.4cqw;
  border: 1px solid rgba(107, 58, 20, 0.4);
  border-left: 0.3cqw solid var(--wax, #8e1408);
  border-radius: 0.2cqw;
  background: rgba(255, 246, 220, 0.85);
  color: #3a2410;
  font-family: var(--font-guild-body, 'Cinzel', serif);
  font-size: max(10px, 0.78cqw);
  font-weight: 600;
  line-height: 1.15;
  text-align: left;
  cursor: pointer;
  touch-action: none;
  user-select: none;
  box-shadow: 0 1px 2px rgba(40, 14, 4, 0.35);
  --wax: #b8901f;
}

.chip:disabled {
  cursor: default;
  opacity: 1;
}

.chip:not(:disabled):hover {
  background: #fff8e4;
}

.chip:focus-visible {
  outline: 2px solid #8e1408;
  outline-offset: 1px;
}

.chip.is-high {
  --wax: #8b0000;
}

.chip.is-medium {
  --wax: #0f6ba8;
}

.chip.is-low {
  --wax: #b8901f;
}

.chip.is-done {
  --wax: #2e8b57;
  opacity: 0.7;
  text-decoration: line-through;
  cursor: default;
}

.chip.is-habit {
  --wax: #d9801a;
}

/* compromisso: marca quadrada, roxa */
.chip.kind-commitment {
  --wax: #5b3a86;
}

.chip.kind-commitment .chip-icon {
  border-radius: 0.1cqw;
}

/* vencimento: marca cinza de canto dobrado */
.chip.kind-due {
  --wax: #46545c;
}

.chip.kind-due .chip-icon {
  border-radius: 0.1cqw;
  clip-path: polygon(0 0, 68% 0, 100% 32%, 100% 100%, 0 100%);
}

/* prazo de projeto e ondas: faixa na cor do projeto, sem selo */
.chip.kind-deadline,
.chip.kind-wave-start,
.chip.kind-wave-end {
  border-left-color: var(--mark);
  background: rgba(255, 246, 220, 0.55);
  font-style: italic;
}

.chip.is-stamped .chip-icon {
  animation: stampDown 0.7s cubic-bezier(0.3, 1.5, 0.5, 1) both;
}

@keyframes stampDown {
  0% {
    transform: translateY(-1.2cqw) scale(2.6);
    opacity: 0;
  }
  45% {
    opacity: 1;
    transform: translateY(0) scale(0.8, 0.7);
  }
  70% {
    transform: scale(1.15, 1.1);
  }
  100% {
    transform: scale(1);
  }
}

.chip-icon {
  flex: 0 0 auto;
  width: max(7px, 0.6cqw);
  height: max(7px, 0.6cqw);
  border-radius: 50%;
  background: var(--wax);
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.25);
}

.chip.kind-deadline .chip-icon,
.chip.kind-wave-start .chip-icon,
.chip.kind-wave-end .chip-icon {
  border-radius: 0;
  background: var(--mark);
  clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 72%, 0 100%);
}

.chip.is-habit .chip-icon {
  border-radius: 0.1cqw;
  transform: rotate(45deg) scale(0.85);
}

.chip-title {
  min-width: 0;
  overflow-wrap: break-word;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
