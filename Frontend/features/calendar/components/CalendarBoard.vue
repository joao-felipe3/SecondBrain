<template>
  <div class="board" role="grid" :aria-label="`Calendário de ${calendar.title.value}`">
    <div class="weekdays" role="row">
      <span v-for="name in WEEKDAYS" :key="name" class="weekday" role="columnheader">{{ name }}</span>
    </div>

    <div class="days">
      <div
        v-for="cell in calendar.cells.value"
        :key="cell.key"
        class="day"
        :class="{
          'is-out': !cell.inMonth,
          'is-today': cell.isToday,
          'is-selected': cell.key === calendar.selected.value,
          'is-drop': drag.overDay.value === cell.key,
        }"
        role="gridcell"
        tabindex="0"
        :data-day="cell.key"
        :aria-selected="cell.key === calendar.selected.value"
        :aria-label="dayLabel(cell)"
        @click="onSelect(cell.key)"
        @keydown.enter.prevent="onSelect(cell.key)"
        @keydown.space.prevent="onSelect(cell.key)"
      >
        <span class="day-number">{{ cell.dayNumber }}</span>

        <span class="flags">
          <span
            v-for="item in marks(cell.key).deadlines"
            :key="item.id"
            class="flag"
            :style="{ '--mark': item.color || '#8e1408' }"
            :title="item.title"
          />
        </span>

        <span class="pips">
          <button
            v-for="item in marks(cell.key).tasks.slice(0, MAX_PIPS)"
            :key="item.id"
            type="button"
            class="pip"
            :class="[pipClass(item), { 'is-stamped': calendar.stamped.value.includes(item.id) }]"
            :title="item.title"
            :aria-label="item.title"
            @pointerdown="startDrag($event, item)"
            @click.stop="onOpen(item)"
          />
          <span v-if="marks(cell.key).tasks.length > MAX_PIPS" class="more">
            +{{ marks(cell.key).tasks.length - MAX_PIPS }}
          </span>
        </span>

        <span class="ribbons">
          <span
            v-for="item in marks(cell.key).waves"
            :key="item.id"
            class="ribbon"
            :class="item.kind"
            :style="{ '--mark': item.color || '#2a4a7a' }"
            :title="item.title"
          />
        </span>
      </div>

      <CalendarRoutes :calendar="calendar" />
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  WEEKDAYS,
  longDayLabel,
  opensCard,
  type CalendarCell,
  type CalendarItem,
} from '~/features/calendar/composables/calendarDays';
import type { CalendarDrag } from '~/features/calendar/composables/useCalendarDrag';
import type { useCalendar } from '~/features/calendar/composables/useCalendar';
import CalendarRoutes from '~/features/calendar/components/CalendarRoutes.vue';

type Calendar = ReturnType<typeof useCalendar>;

const props = defineProps<{ calendar: Calendar; drag: CalendarDrag }>();
const emit = defineEmits<{
  (e: 'select', day: string): void;
  (e: 'open', item: CalendarItem): void;
}>();

/** Marcas de tarefa e compromisso que cabem num quadrado; as outras viram "+N" */
const MAX_PIPS = 3;

function marks(key: string) {
  const items = props.calendar.itemsOf(key);
  return {
    tasks: items.filter(opensCard),
    deadlines: items.filter((i) => i.kind === 'deadline').slice(0, 2),
    waves: items.filter((i) => i.kind === 'wave-start' || i.kind === 'wave-end').slice(0, 2),
  };
}

function pipClass(item: CalendarItem) {
  if (item.kind === 'commitment' || item.kind === 'due') return `is-${item.kind}`;
  if (item.done) return 'is-done';
  if (item.kind === 'habit') return 'is-habit';
  return `is-${item.priority ?? 'low'}`;
}

function dayLabel(cell: CalendarCell) {
  const count = props.calendar.itemsOf(cell.key).length;
  const what = count === 0 ? 'nada marcado' : count === 1 ? '1 item' : `${count} itens`;
  return `${longDayLabel(cell.key)}, ${what}`;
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
  if (item.done || item.kind === 'commitment' || item.kind === 'due') return;
  props.drag.begin(event, item.id, item.title);
}
</script>

<style scoped>
/* tudo em unidades do palco (cqw), para os quadrados acompanharem a arte em qualquer tela */
.board {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  gap: 0.35cqw;
  color: #3a2410;
  font-family: var(--font-guild-title, 'Cinzel', serif);
}

.weekdays,
.days {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 0.28cqw;
}

.weekdays {
  flex: 0 0 auto;
}

.weekday {
  text-align: center;
  font-size: max(9px, 0.78cqw);
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #6b3a14;
  border-bottom: 1px solid rgba(107, 58, 20, 0.45);
  padding-bottom: 0.2cqw;
}

.days {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  grid-template-rows: repeat(6, 1fr);
}

.day {
  position: relative;
  min-width: 0;
  min-height: 0;
  padding: 0.3cqw 0.35cqw;
  border: 1px solid rgba(107, 58, 20, 0.3);
  border-radius: 0.3cqw;
  background: rgba(255, 236, 190, 0.2);
  cursor: pointer;
  user-select: none;
  transition:
    background 0.15s ease,
    box-shadow 0.15s ease;
}

.day:hover {
  background: rgba(255, 244, 214, 0.5);
}

.day:focus-visible {
  outline: 2px solid #8e1408;
  outline-offset: 1px;
}

.day.is-out {
  opacity: 0.5;
}

.day.is-today {
  border: 2px solid #8e1408;
}

.day.is-selected {
  background: rgba(255, 244, 214, 0.65);
  box-shadow:
    inset 0 0 0 2px rgba(190, 120, 20, 0.85),
    0 0 0.8cqw rgba(255, 190, 80, 0.55);
}

/* quadrado sob a missão arrastada */
.day.is-drop {
  background: rgba(255, 250, 225, 0.85);
  box-shadow:
    inset 0 0 0 2px #8e1408,
    0 0 1cqw rgba(142, 20, 8, 0.45);
}

.day-number {
  font-size: max(10px, 1cqw);
  font-weight: 700;
  line-height: 1;
}

.flags {
  position: absolute;
  top: 0.25cqw;
  right: 0.3cqw;
  display: flex;
  gap: 0.15cqw;
}

/* flâmula do prazo final do projeto, na cor dele */
.flag {
  width: max(7px, 0.55cqw);
  height: max(11px, 0.95cqw);
  background: var(--mark);
  clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 72%, 0 100%);
  filter: drop-shadow(0 1px 0 rgba(40, 14, 4, 0.5));
}

.pips {
  position: absolute;
  left: 0.35cqw;
  bottom: 0.55cqw;
  display: flex;
  align-items: center;
  gap: 0.22cqw;
}

/* carimbo: o selo cai de cima, bate com um quique e solta um anel de impacto */
.pip.is-stamped {
  animation: stampDown 0.7s cubic-bezier(0.3, 1.5, 0.5, 1) both;
}

.pip.is-stamped::after {
  content: '';
  position: absolute;
  inset: -2px;
  border-radius: inherit;
  border: 2px solid rgba(142, 20, 8, 0.85);
  animation: stampRing 0.7s ease-out both;
  pointer-events: none;
}

@keyframes stampDown {
  0% {
    transform: translateY(-1.4cqw) scale(2.3);
    opacity: 0;
  }
  45% {
    opacity: 1;
    transform: translateY(0) scale(0.8, 0.7);
  }
  70% {
    transform: scale(1.12, 1.08);
  }
  100% {
    transform: scale(1);
  }
}

@keyframes stampRing {
  0%,
  40% {
    opacity: 0;
    transform: scale(1);
  }
  50% {
    opacity: 0.9;
  }
  100% {
    opacity: 0;
    transform: scale(2.6);
  }
}

/* selo de cera: prioridade alta (vermelho), média (azul), baixa (dourado); feita (verde); hábito (losango) */
.pip {
  width: max(9px, 0.85cqw);
  height: max(9px, 0.85cqw);
  padding: 0;
  border: 0;
  border-radius: 50%;
  cursor: pointer;
  touch-action: none;
  background: radial-gradient(circle at 35% 30%, var(--wax-light), var(--wax) 62%, var(--wax-dark));
  box-shadow:
    0 1px 1px rgba(40, 14, 4, 0.6),
    inset 0 0 0 1px rgba(0, 0, 0, 0.25);
  --wax: #8b0000;
  --wax-light: #d65a4a;
  --wax-dark: #4a0000;
}

.pip.is-high {
  --wax: #8b0000;
  --wax-light: #d65a4a;
  --wax-dark: #4a0000;
}

.pip.is-medium {
  --wax: #0f6ba8;
  --wax-light: #5aa9d8;
  --wax-dark: #06395c;
}

.pip.is-low {
  --wax: #b8901f;
  --wax-light: #f0d577;
  --wax-dark: #6b5010;
}

.pip.is-done {
  --wax: #2e8b57;
  --wax-light: #7bcf9f;
  --wax-dark: #14502f;
  cursor: default;
  opacity: 0.8;
}

.pip.is-habit {
  --wax: #d9801a;
  --wax-light: #f7c36b;
  --wax-dark: #7a410a;
  border-radius: 0.12cqw;
  transform: rotate(45deg) scale(0.82);
}

.pip.is-commitment {
  --wax: #5b3a86;
  --wax-light: #a98ad0;
  --wax-dark: #2f1a4c;
  border-radius: 0.12cqw;
}

/* um bilhete com o canto dobrado */
.pip.is-due {
  --wax: #46545c;
  --wax-light: #93a5ae;
  --wax-dark: #222b30;
  border-radius: 0.12cqw;
  clip-path: polygon(0 0, 68% 0, 100% 32%, 100% 100%, 0 100%);
}

.pip:focus-visible {
  outline: 2px solid #8e1408;
  outline-offset: 2px;
}

.more {
  font-size: max(8px, 0.68cqw);
  font-weight: 700;
  color: #6b3a14;
}

/* faixa da onda: começa à esquerda do quadrado e termina à direita, na cor do projeto */
.ribbons {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0.12cqw;
  display: flex;
  flex-direction: column;
  gap: 0.12cqw;
}

.ribbon {
  display: block;
  height: 0.3cqw;
  min-height: 3px;
  width: 62%;
  background: var(--mark);
  opacity: 0.9;
}

.ribbon.wave-start {
  margin-left: 0.2cqw;
  clip-path: polygon(0 0, 100% 0, 88% 50%, 100% 100%, 0 100%);
}

.ribbon.wave-end {
  margin-left: auto;
  margin-right: 0.2cqw;
  clip-path: polygon(12% 50%, 0 0, 100% 0, 100% 100%, 0 100%);
}
</style>
