<!--
  Semana da Agenda no celular: os sete dias em lista, cada um com o que tem. Tocar no dia o escolhe (é nele que entra o
  "Compromisso"); tocar num item abre o mesmo cartão da visão do mês.
-->
<template>
  <div class="week-list">
    <section
      v-for="cell in calendar.cells.value"
      :key="cell.key"
      class="week-day"
      :class="{
        'is-today': cell.isToday,
        'is-selected': cell.key === calendar.selected.value,
        'is-empty': !calendar.itemsOf(cell.key).length,
      }"
      :data-day="cell.key"
    >
      <button
        type="button"
        class="week-head"
        :aria-label="longDayLabel(cell.key)"
        :aria-pressed="cell.key === calendar.selected.value"
        @click="calendar.select(cell.key)"
      >
        <span>{{ WEEKDAYS[cell.weekday] }}</span>
        <strong>{{ cell.dayNumber }}</strong>
      </button>
      <ul class="week-items">
        <li v-for="item in calendar.itemsOf(cell.key)" :key="item.id">
          <component
            :is="opensCard(item) ? 'button' : 'p'"
            :type="opensCard(item) ? 'button' : undefined"
            class="week-item"
            :class="{ 'is-done': item.done, 'is-note': !opensCard(item) }"
            @click="opensCard(item) && emit('open', item)"
          >
            <span class="week-seal" :class="sealClass(item)" aria-hidden="true">
              <svg viewBox="0 0 20 20"><path :d="ICONS[sealClass(item)]" /></svg>
            </span>
            <span class="week-title">{{ item.commitment?.name ?? item.due?.name ?? item.title }}</span>
            <span v-if="item.commitment" class="week-meta">{{ commitmentHours(item.commitment) }}</span>
            <span v-else-if="item.due" class="week-meta">Vencimento</span>
          </component>
        </li>
        <li v-if="!calendar.itemsOf(cell.key).length" class="week-empty">Nada marcado</li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import {
  WEEKDAYS,
  commitmentHours,
  longDayLabel,
  opensCard,
  type CalendarItem,
} from '~/features/calendar/composables/calendarDays';
import type { useCalendar } from '~/features/calendar/composables/useCalendar';

defineProps<{ calendar: ReturnType<typeof useCalendar> }>();
const emit = defineEmits<{ open: [item: CalendarItem] }>();

/** o medalhão diz o que é o item: pergaminho (missão), ampulheta (compromisso), bandeira (onda ou prazo)... */
const ICONS = {
  'is-mission': 'M5 4h9a2 2 0 0 1 2 2v10H7a2 2 0 0 1-2-2V4zM8 8h5M8 11h5',
  'is-habit': 'M15 8a5.5 5.5 0 0 0-10-1M5 12a5.5 5.5 0 0 0 10 1M5 3v4h4M15 17v-4h-4',
  'is-done': 'M4 10.5 8 14.5 16 5.5',
  'is-commitment': 'M5 3h10M5 17h10M6 3c0 5 4 5 4 7s-4 2-4 7M14 3c0 5-4 5-4 7s4 2 4 7',
  'is-due': 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM10 6v4l3 2',
  'is-note': 'M5 18V3M5 4h11l-3 3.5L16 11H5',
} as const;

function sealClass(item: CalendarItem): keyof typeof ICONS {
  if (item.commitment) return 'is-commitment';
  if (item.due) return 'is-due';
  if (!opensCard(item)) return 'is-note';
  if (item.done) return 'is-done';
  return item.kind === 'habit' ? 'is-habit' : 'is-mission';
}
</script>

<style scoped>
.week-list {
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 2px;
}

/* fio de latão que liga as flâmulas dos dias */
.week-list::before {
  content: '';
  position: absolute;
  top: 14px;
  bottom: 14px;
  left: 23px;
  width: 2px;
  background: linear-gradient(180deg, #c99748, #8a6228);
}

.week-day {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 9px;
}

.week-head {
  position: relative;
  display: flex;
  flex: 0 0 48px;
  flex-direction: column;
  align-items: center;
  min-height: 62px;
  padding: 8px 0 14px;
  background: linear-gradient(180deg, #6b4123, #3d200d);
  box-shadow: inset 0 3px 0 #e1b663;
  border-radius: 4px 4px 0 0;
  clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 85%, 0 100%);
  color: #f1d59c;
  font: 700 0.66rem/1.2 var(--font-guild-body);
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.week-head strong {
  color: #fff0c8;
  font-size: 1.1rem;
}

.week-head::after {
  content: '◆';
  margin-top: 2px;
  color: #e9bd62;
  font-size: 0.45rem;
}

.is-today .week-head,
.is-selected .week-head {
  background: linear-gradient(180deg, #b9331f, #6a140a);
  color: #fff4dc;
}

.is-selected .week-head {
  box-shadow:
    inset 0 3px 0 #f6d98f,
    inset 0 0 0 1.5px #e9bd62;
}

.week-items {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-self: center;
  gap: 5px;
  min-width: 0;
  margin: 0;
  padding: 0;
  list-style: none;
}

.week-item {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  min-height: 44px;
  margin: 0;
  padding: 6px 10px 6px 8px;
  border: 1px solid #d8b878;
  border-radius: 9px;
  background: #fffaf0;
  box-shadow: 0 1px 4px rgba(96, 60, 20, 0.34);
  color: #241307;
  font: 600 0.84rem/1.2 var(--font-guild-body);
  text-align: left;
}

.week-item.is-note {
  background: #e6e3ea;
  box-shadow: none;
  color: #4a3a5a;
  font-weight: 500;
  font-style: italic;
}

.week-item.is-done .week-title {
  color: #6b5a3c;
  text-decoration: line-through;
}

.week-title {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.week-meta {
  flex: none;
  padding: 3px 8px;
  border-radius: 999px;
  background: #efe4f8;
  color: #4a2378;
  font-size: 0.72rem;
  font-weight: 700;
}

.week-seal {
  display: grid;
  flex: none;
  place-items: center;
  width: 27px;
  height: 27px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #d98a2b, #8a4a08);
  box-shadow:
    0 0 0 1.5px #e9bd62,
    0 2px 3px rgba(60, 30, 4, 0.4);
}

.week-seal svg {
  width: 15px;
  height: 15px;
  fill: none;
  stroke: #fff;
  stroke-width: 1.7;
  stroke-linejoin: round;
  stroke-linecap: round;
}

.week-seal.is-commitment {
  background: radial-gradient(circle at 35% 30%, #8a5cc4, #46207a);
}

.week-seal.is-note {
  background: radial-gradient(circle at 35% 30%, #4a74b0, #1c3560);
}

.week-seal.is-due {
  background: radial-gradient(circle at 35% 30%, #708693, #34444e);
}

.week-seal.is-done {
  background: radial-gradient(circle at 35% 30%, #3b9c66, #15532f);
}

/* dia vazio: uma plaqueta baixa e um filete */
.is-empty {
  align-items: center;
}

.is-empty .week-head {
  flex-direction: row;
  justify-content: center;
  gap: 4px;
  min-height: 30px;
  padding: 0 4px;
  border: 1px solid rgba(165, 118, 47, 0.55);
  border-radius: 7px;
  background: #e6d2a6;
  box-shadow: none;
  clip-path: none;
  color: #7a5a32;
  font-size: 0.56rem;
}

.is-empty .week-head strong {
  color: #5a3a18;
  font-size: 0.82rem;
}

.is-empty .week-head::after {
  display: none;
}

.is-empty.is-today .week-head,
.is-empty.is-selected .week-head {
  background: linear-gradient(180deg, #b9331f, #6a140a);
  color: #fff4dc;
}

.is-empty.is-today .week-head strong,
.is-empty.is-selected .week-head strong {
  color: #fff4dc;
}

.week-empty {
  height: 12px;
  overflow: hidden;
  background:
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 84 12'%3E%3Cpath d='M2 6h30M52 6h30' stroke='%23a5762f'/%3E%3Cpath d='M42 1l5 5-5 5-5-5z' fill='%23a5762f'/%3E%3Ccircle cx='35' cy='6' r='1.6' fill='%23a5762f'/%3E%3Ccircle cx='49' cy='6' r='1.6' fill='%23a5762f'/%3E%3C/svg%3E")
      center / 84px 12px no-repeat,
    linear-gradient(
        90deg,
        transparent,
        rgba(165, 118, 47, 0.45) 30%,
        rgba(165, 118, 47, 0.45) 70%,
        transparent
      )
      center / 100% 1px no-repeat;
  color: transparent;
  font-size: 1px;
  opacity: 0.8;
}

.week-head:focus-visible,
.week-item:focus-visible {
  outline: 2px solid #b0451f;
  outline-offset: -2px;
}
</style>
