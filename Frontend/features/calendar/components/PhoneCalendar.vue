<!--
  Agenda no celular: o mês em cima e as missões do dia escolhido logo abaixo, sem outra janela; ou a semana em lista
  (`PhoneWeek.vue`). No computador é a Sala de Campanhas pintada (`CalendarRoom.vue`).
-->
<template>
  <PhoneRoom
    class="agenda-room"
    title="Agenda"
    eyebrow="Sala de Campanhas"
    art="agenda-room"
    art-pos="center top"
    planks
  >
    <template #ambient><PhoneAgendaStage /></template>
    <template #status><CalendarFilters inline /></template>

    <div class="almanac">
      <section class="month" :role="isWeek ? undefined : 'grid'" :aria-label="`Calendário de ${title}`">
        <div class="almanac-head">
          <div class="view-switch" role="group" aria-label="Visão do calendário">
            <button
              v-for="option in VIEWS"
              :key="option.id"
              type="button"
              :class="{ 'is-on': calendar.view.value === option.id }"
              :aria-pressed="calendar.view.value === option.id"
              :data-view="option.id"
              @click="calendar.setView(option.id)"
            >
              <svg viewBox="0 0 16 16" aria-hidden="true"><path :d="option.icon" /></svg>
              {{ option.label }}
            </button>
          </div>
          <div class="month-nav" :class="{ 'is-week': isWeek }">
            <button
              type="button"
              class="is-arrow"
              :aria-label="isWeek ? 'Semana anterior' : `Mês anterior: ${around.before}`"
              @click="calendar.previous()"
            >
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 4.5 7 10l5.5 5.5" /></svg>
            </button>
            <h2 class="month-name" aria-live="polite">
              <span>{{ title }}</span>
            </h2>
            <button
              type="button"
              class="is-arrow"
              :aria-label="isWeek ? 'Próxima semana' : `Próximo mês: ${around.after}`"
              @click="calendar.next()"
            >
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 4.5 13 10l-5.5 5.5" /></svg>
            </button>
            <button type="button" class="is-today" @click="calendar.goToday()">Hoje</button>
          </div>
        </div>
        <PhoneWeek v-if="isWeek" :calendar="calendar" @open="(item) => emit('open', item)" />
        <template v-else>
          <div class="week is-weekdays" role="row">
            <span v-for="name in WEEKDAYS" :key="name" role="columnheader">{{ name }}</span>
          </div>
          <div v-for="week in weeks" :key="week[0]!.key" class="week" role="row">
            <button
              v-for="cell in week"
              :key="cell.key"
              type="button"
              class="day"
              :class="{
                'is-out': !cell.inMonth,
                'is-today': cell.isToday,
                'is-selected': cell.key === calendar.selected.value,
              }"
              role="gridcell"
              :aria-selected="cell.key === calendar.selected.value"
              :data-day="cell.key"
              :aria-label="dayLabel(cell.key)"
              @click="calendar.select(cell.key)"
            >
              {{ cell.dayNumber }}
              <span class="dots">
                <i
                  v-for="item in dots(cell.key)"
                  :key="item.id"
                  :class="dotClass(item)"
                  :style="item.kind === 'deadline' ? { background: item.color } : undefined"
                />
              </span>
              <span v-if="hasWave(cell.key)" class="wave" />
            </button>
          </div>
        </template>
      </section>
    </div>

    <template v-if="!isWeek">
      <div class="day-heading-row">
        <h2 class="day-title" aria-live="polite">{{ dayTitle }}</h2>
        <PhoneHallFiligree kind="section-scroll" class="day-heading-scroll" />
        <span class="day-heading-rule" aria-hidden="true" />
      </div>
      <template v-for="item in calendar.selectedItems.value" :key="item.id">
        <button
          v-if="isMission(item)"
          type="button"
          class="ph-card agenda-card"
          @click="emit('open', item)"
        >
          <PhoneTaskSeal
            :label="item.done ? '✓' : `P${Number(item.task?.priority) || 1}`"
            :seal-class="sealClass(item)"
            :tone="missionTone(item)"
          />
          <span class="ph-card-text">
            <span class="ph-card-title">{{ item.title }}</span>
            <span class="ph-card-meta">
              <span v-if="isLate(item)" class="is-late">Atrasada · </span>{{ details(item) }}
            </span>
          </span>
          <svg class="agenda-card-chevron" viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="m6 3.5 4.5 4.5L6 12.5"
              fill="none"
              stroke="currentColor"
              stroke-width="1.9"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </button>
        <button
          v-else-if="item.commitment"
          type="button"
          class="ph-card agenda-card"
          @click="emit('open', item)"
        >
          <PhoneTaskSeal label="◷" seal-class="is-commitment" tone="commitment" />
          <span class="ph-card-text">
            <span class="ph-card-title">{{ item.commitment.name }}</span>
            <span class="ph-card-meta">Compromisso · {{ commitmentDetails(item.commitment) }}</span>
          </span>
          <svg class="agenda-card-chevron" viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="m6 3.5 4.5 4.5L6 12.5"
              fill="none"
              stroke="currentColor"
              stroke-width="1.9"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </button>
        <button
          v-else-if="item.due"
          type="button"
          class="ph-card agenda-card"
          @click="emit('open', item)"
        >
          <PhoneTaskSeal :label="DUE_KINDS[item.due.kind].icon" seal-class="is-due" tone="due" />
          <span class="ph-card-text">
            <span class="ph-card-title">{{ item.due.name }}</span>
            <span class="ph-card-meta">Vencimento · {{ DUE_KINDS[item.due.kind].title }}</span>
          </span>
          <svg class="agenda-card-chevron" viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="m6 3.5 4.5 4.5L6 12.5"
              fill="none"
              stroke="currentColor"
              stroke-width="1.9"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </button>
        <p v-else class="day-mark" :style="{ borderLeftColor: item.color || '#ffd98a' }">
          <span class="day-mark-seal" aria-hidden="true"
            ><svg viewBox="0 0 20 20"><path d="M5 18V3M5 4h11l-3 3.5L16 11H5" /></svg
          ></span>
          {{ item.title }}
        </p>
      </template>
      <p v-if="!calendar.selectedItems.value.length" class="ph-empty">Nada marcado para este dia.</p>
    </template>

    <div class="calendar-actions">
      <button type="button" class="ph-btn is-wood agenda-wood-btn add" @click="emit('add')">
        <svg class="wood-btn-icon" viewBox="0 0 20 20" aria-hidden="true">
          <path d="M10 4v12M4 10h12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
        </svg>
        Compromisso
      </button>
      <button type="button" class="ph-btn is-wood agenda-wood-btn" @click="openDueItems()">
        <svg class="wood-btn-icon" viewBox="0 0 20 20" aria-hidden="true">
          <path
            d="M5 3.5h8.2L16 6.3v10.2a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-12a1 1 0 0 1 1-1Z"
            fill="rgba(245, 216, 150, 0.16)"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linejoin="round"
          />
          <path
            d="M7.2 8.2h5.6M7.2 11h3.2"
            stroke="currentColor"
            stroke-width="1.3"
            stroke-linecap="round"
          />
          <circle cx="13.2" cy="13.8" r="2.3" fill="#b52a1c" stroke="#f5d896" stroke-width="1" />
        </svg>
        Vencimentos
      </button>
      <button type="button" class="ph-btn is-wood agenda-wood-btn" @click="openWeeklyReview">
        <svg class="wood-btn-icon" viewBox="0 0 20 20" aria-hidden="true">
          <circle
            cx="10"
            cy="10"
            r="6.8"
            fill="rgba(245, 216, 150, 0.14)"
            stroke="currentColor"
            stroke-width="1.5"
          />
          <path
            d="M10 4.6 11.4 8.6 15.4 10 11.4 11.4 10 15.4 8.6 11.4 4.6 10 8.6 8.6Z"
            fill="currentColor"
          />
        </svg>
        Revisão da semana
      </button>
    </div>
  </PhoneRoom>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import PhoneRoom from '~/components/phone/PhoneRoom.vue';
import PhoneHallFiligree from '~/features/hall/components/PhoneHallFiligree.vue';
import PhoneTaskSeal from '~/features/tasks/components/phone/PhoneTaskSeal.vue';
import { openDueItems } from '~/composables/useDueItems';
import { DUE_KINDS } from '~/composables/utils/dueItems';
import { openWeeklyReview } from '~/composables/ui/useWeeklyReviewDialog';
import PhoneAgendaStage from '~/features/calendar/components/PhoneAgendaStage.vue';
import PhoneWeek from '~/features/calendar/components/PhoneWeek.vue';
import CalendarFilters from '~/features/calendar/components/CalendarFilters.vue';
import {
  MONTHS,
  WEEKDAYS,
  commitmentDetails,
  dayToDate,
  longDayLabel,
  shiftMonth,
  type CalendarItem,
  type DayKey,
} from '~/features/calendar/composables/calendarDays';
import type { useCalendar } from '~/features/calendar/composables/useCalendar';
import { dueAfterAbsence } from '~/composables/utils/absence';
import { isWaiting } from '~/composables/utils/waiting';
import { minutesText } from '~/features/tasks/composables/taskRow';

const props = defineProps<{ calendar: ReturnType<typeof useCalendar> }>();
const emit = defineEmits<{ open: [item: CalendarItem]; add: [] }>();

const VIEWS = [
  { id: 'month', label: 'Mês', icon: 'M2.5 3.5h11v10h-11zM2.5 7h11M6.2 7v6.5M9.8 7v6.5M5 2v3M11 2v3' },
  { id: 'week', label: 'Semana', icon: 'M2.5 4h2M7 4h6.5M2.5 8h2M7 8h6.5M2.5 12h2M7 12h6.5' },
] as const;
const isWeek = computed(() => props.calendar.view.value === 'week');

const STATUS: Record<string, string> = { doing: 'Em combate', review: 'Em revisão', done: 'Cumprida' };

/** "Dezembro" ou "27 dez a 2 jan"; o ano só aparece quando não é o de hoje */
const title = computed(() => {
  if (isWeek.value) {
    const year = ` ${dayToDate(props.calendar.todayKey.value).getFullYear()}`;
    const label = props.calendar.title.value;
    return label.endsWith(year) ? label.slice(0, -year.length) : label;
  }
  const date = dayToDate(props.calendar.cursor.value);
  const month = MONTHS[date.getMonth()]!;
  const sameYear = date.getFullYear() === dayToDate(props.calendar.todayKey.value).getFullYear();
  return sameYear ? month : `${month} ${date.getFullYear()}`;
});
const monthName = (delta: number) =>
  MONTHS[dayToDate(shiftMonth(props.calendar.cursor.value, delta)).getMonth()]!;
const around = computed(() => ({ before: monthName(-1), after: monthName(1) }));

/** as semanas do mês, sem a última linha quando ela é toda do mês seguinte */
const weeks = computed(() => {
  const cells = props.calendar.cells.value;
  return Array.from({ length: Math.ceil(cells.length / 7) }, (_, i) =>
    cells.slice(i * 7, i * 7 + 7),
  ).filter((week) => week.some((cell) => cell.inMonth));
});

const isMission = (item: CalendarItem) => item.kind === 'task' || item.kind === 'habit';
const missionsOf = (items: CalendarItem[]) => {
  const count = items.filter(isMission).length;
  return count === 0 ? '' : count === 1 ? '1 missão' : `${count} missões`;
};

const dayTitle = computed(() => {
  const date = dayToDate(props.calendar.selected.value);
  const weekday = date.toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '');
  // com outro mês na tela, o dia escolhido diz de que mês é
  const month = MONTHS[date.getMonth()]!;
  const elsewhere =
    props.calendar.selected.value.slice(0, 7) !== props.calendar.cursor.value.slice(0, 7);
  const day =
    `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${date.getDate()}` +
    (elsewhere ? ` de ${month.toLowerCase()}` : '');
  return [day, missionsOf(props.calendar.selectedItems.value)].filter(Boolean).join(' · ');
});
const commitmentsOf = (items: CalendarItem[]) => {
  const count = items.filter((item) => item.commitment).length;
  return count === 0 ? '' : count === 1 ? '1 compromisso' : `${count} compromissos`;
};
const duesOf = (items: CalendarItem[]) => {
  const count = items.filter((item) => item.due).length;
  return count === 0 ? '' : count === 1 ? '1 vencimento' : `${count} vencimentos`;
};
const dayLabel = (key: DayKey) => {
  const items = props.calendar.itemsOf(key);
  return [longDayLabel(key), commitmentsOf(items), duesOf(items), missionsOf(items)]
    .filter(Boolean)
    .join(', ');
};

/** até 4 marcas por dia: compromissos, vencimentos, missões, hábitos e prazos de projeto */
const dots = (key: DayKey) =>
  props.calendar
    .itemsOf(key)
    .filter((item) => isMission(item) || item.commitment || item.due || item.kind === 'deadline')
    .slice(0, 4);
const hasWave = (key: DayKey) =>
  props.calendar.itemsOf(key).some((item) => item.kind.startsWith('wave'));

function dotClass(item: CalendarItem) {
  if (item.kind === 'deadline') return 'is-deadline';
  if (item.commitment) return 'is-commitment';
  if (item.due) return 'is-due';
  if (item.done) return 'is-done';
  return item.kind === 'habit' ? 'is-habit' : `is-${item.priority ?? 'low'}`;
}
function sealClass(item: CalendarItem) {
  if (item.done) return 'is-green';
  return item.priority === 'high' ? 'is-red' : '';
}
const missionTone = (item: CalendarItem): 'done' | 'late' | 'soon' | 'future' =>
  item.done
    ? 'done'
    : isLate(item) || item.priority === 'high'
      ? 'late'
      : item.priority === 'medium'
        ? 'soon'
        : 'future';

const isLate = (item: CalendarItem) =>
  !item.done && !isWaiting(item.task) && dueAfterAbsence(item.day) < props.calendar.todayKey.value;
function details(item: CalendarItem) {
  const status = item.done ? 'done' : String(item.task?.status);
  return [
    isWaiting(item.task)
      ? 'Em espera'
      : item.kind === 'habit' && !item.done
        ? 'Hábito'
        : (STATUS[status] ?? 'A cumprir'),
    minutesText(item.task?.pertExpectedMinutes),
    item.projectName,
  ]
    .filter(Boolean)
    .join(' · ');
}
</script>

<style scoped src="./PhoneCalendar.css"></style>
