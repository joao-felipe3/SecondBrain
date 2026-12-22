<template>
  <div class="mobile">
    <img class="backdrop" :src="CALENDAR_BG_URL" alt="" aria-hidden="true" decoding="async" />

    <header class="top">
      <button type="button" class="icon" aria-label="Retornar ao Saguão" @click="emit('back')">
        🏛️
      </button>
      <div class="nav">
        <button type="button" class="arrow" aria-label="Mês anterior" @click="calendar.previous()">
          ‹
        </button>
        <h1 class="title" aria-live="polite">{{ calendar.title.value }}</h1>
        <button type="button" class="arrow" aria-label="Próximo mês" @click="calendar.next()">›</button>
      </div>
      <button type="button" class="today" @click="calendar.goToday()">Hoje</button>
    </header>

    <div class="filters-row">
      <button type="button" class="today" @click="openWeeklyReview()">Revisão da semana</button>
      <CalendarFilters inline />
    </div>

    <main
      class="paper diegetic-parchment"
      role="grid"
      :aria-label="`Calendário de ${calendar.title.value}`"
    >
      <div class="weekdays" role="row">
        <span v-for="name in WEEKDAYS" :key="name" class="weekday" role="columnheader">{{ name }}</span>
      </div>
      <div class="days">
        <button
          v-for="cell in calendar.cells.value"
          :key="cell.key"
          type="button"
          class="day"
          :class="{
            'is-out': !cell.inMonth,
            'is-today': cell.isToday,
            'is-selected': cell.key === calendar.selected.value,
          }"
          role="gridcell"
          :data-day="cell.key"
          :aria-label="longDayLabel(cell.key)"
          @click="pick(cell.key)"
        >
          <span class="number">{{ cell.dayNumber }}</span>
          <span class="dots">
            <i
              v-for="item in dots(cell.key)"
              :key="item.id"
              class="dot"
              :class="dotClass(item)"
              :style="item.kind === 'deadline' ? { background: item.color || '#8e1408' } : undefined"
            />
          </span>
          <span v-if="hasWave(cell.key)" class="wave" aria-hidden="true" />
        </button>
      </div>
    </main>

    <CalendarDrawerMobile
      :is-open="drawerOpen"
      :day="calendar.selected.value"
      :items="calendar.selectedItems.value"
      @close="drawerOpen = false"
      @select-item="(item) => emit('open', item)"
    />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { WEEKDAYS, longDayLabel, type CalendarItem } from '~/features/calendar/composables/calendarDays';
import type { useCalendar } from '~/features/calendar/composables/useCalendar';
import { openWeeklyReview } from '~/composables/ui/useWeeklyReviewDialog';
import { CALENDAR_BG_URL } from '~/features/calendar/composables/useCalendarScene';
import CalendarFilters from '~/features/calendar/components/CalendarFilters.vue';
import CalendarDrawerMobile from '~/features/calendar/components/CalendarDrawerMobile.vue';

type Calendar = ReturnType<typeof useCalendar>;

const props = defineProps<{ calendar: Calendar }>();
const emit = defineEmits<{
  (e: 'open', item: CalendarItem): void;
  (e: 'back'): void;
}>();

const drawerOpen = ref(false);

function pick(key: string) {
  props.calendar.select(key);
  drawerOpen.value = true;
}

/** até 4 marcas por quadrado: tarefas, hábitos e prazos de projetos */
function dots(key: string) {
  return props.calendar
    .itemsOf(key)
    .filter((item) => item.kind === 'task' || item.kind === 'habit' || item.kind === 'deadline')
    .slice(0, 4);
}

const hasWave = (key: string) =>
  props.calendar.itemsOf(key).some((item) => item.kind === 'wave-start' || item.kind === 'wave-end');

function dotClass(item: CalendarItem) {
  if (item.kind === 'deadline') return 'is-deadline';
  if (item.done) return 'is-done';
  if (item.kind === 'habit') return 'is-habit';
  return `is-${item.priority ?? 'low'}`;
}
</script>

<style scoped>
.mobile {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: calc(10px + env(safe-area-inset-top, 0px)) 12px calc(12px + env(safe-area-inset-bottom, 0px));
  box-sizing: border-box;
  overflow-y: auto;
  color: #f3dcaa;
  font-family: var(--font-guild-title, 'Cinzel', serif);
}

/* a mesma sala, escurecida atrás do cartão */
.backdrop {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 50% 45%;
  filter: blur(2px) brightness(0.36) saturate(0.85);
  pointer-events: none;
  z-index: 0;
}

.top,
.filters-row,
.paper {
  position: relative;
  z-index: 1;
}

.filters-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.top {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 8px;
}

.icon,
.today {
  height: 42px;
  border: 1.5px solid hsl(30, 45%, 40%);
  border-radius: 21px;
  background: linear-gradient(180deg, hsl(24, 35%, 26%) 0%, hsl(20, 40%, 16%) 100%);
  color: hsl(38, 65%, 86%);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 3px 8px rgba(0, 0, 0, 0.55);
}

.icon {
  width: 42px;
  font-size: 1.15rem;
}

.today {
  padding: 0 14px;
}

.nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-width: 0;
}

.title {
  margin: 0;
  font-size: clamp(0.95rem, 4.6vw, 1.2rem);
  color: #f3d27a;
  text-shadow: 0 1px 0 #2a1204;
  white-space: nowrap;
}

.arrow {
  width: 38px;
  height: 38px;
  flex: 0 0 auto;
  border: 2px solid #3a1c08;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #f2d58a, #b0851f 62%, #6b4a10);
  color: #2e1606;
  font: inherit;
  font-size: 1.4rem;
  line-height: 1;
  cursor: pointer;
}

.paper {
  padding: 12px 10px 14px;
  border-radius: 10px;
  color: #3a2410;
}

.weekdays,
.days {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 4px;
}

.weekday {
  padding-bottom: 4px;
  text-align: center;
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
  color: #6b3a14;
  border-bottom: 1px solid rgba(107, 58, 20, 0.45);
}

.days {
  margin-top: 6px;
}

.day {
  position: relative;
  aspect-ratio: 1 / 1.1;
  padding: 4px 3px;
  border: 1px solid rgba(107, 58, 20, 0.3);
  border-radius: 6px;
  background: rgba(255, 236, 190, 0.25);
  color: inherit;
  font: inherit;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
}

.day.is-out {
  opacity: 0.5;
}

.day.is-today {
  border: 2px solid #8e1408;
}

.day.is-selected {
  background: rgba(255, 244, 214, 0.75);
  box-shadow: inset 0 0 0 2px rgba(190, 120, 20, 0.85);
}

.day:focus-visible {
  outline: 2px solid #8e1408;
  outline-offset: 1px;
}

.number {
  font-size: 0.9rem;
  font-weight: 700;
}

.dots {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 2px;
  min-height: 8px;
}

.dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #b8901f;
}

.dot.is-high {
  background: #8b0000;
}

.dot.is-medium {
  background: #0f6ba8;
}

.dot.is-done {
  background: #2e8b57;
}

.dot.is-habit {
  background: #d9801a;
  border-radius: 1px;
  transform: rotate(45deg) scale(0.85);
}

.dot.is-deadline {
  border-radius: 0;
  clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 72%, 0 100%);
}

.wave {
  position: absolute;
  left: 4px;
  right: 4px;
  bottom: 2px;
  height: 3px;
  border-radius: 2px;
  background: #2a4a7a;
  opacity: 0.8;
}
</style>
