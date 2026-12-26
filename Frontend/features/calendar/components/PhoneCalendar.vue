<!--
  Agenda no celular: o mês em cima e as missões do dia escolhido logo abaixo, sem outra janela. No computador é a Sala
  de Campanhas pintada (`CalendarRoom.vue`).
-->
<template>
  <PhoneRoom :title="title" art="calendar" planks>
    <template #status><CalendarFilters inline /></template>

    <section class="ph-paper month" role="grid" :aria-label="`Calendário de ${title}`">
      <div class="month-nav">
        <button
          type="button"
          :aria-label="`Mês anterior: ${around.before}`"
          @click="calendar.previous()"
        >
          ‹ {{ around.before }}
        </button>
        <button type="button" class="is-today" @click="calendar.goToday()">Hoje</button>
        <button type="button" :aria-label="`Próximo mês: ${around.after}`" @click="calendar.next()">
          {{ around.after }} ›
        </button>
      </div>
      <div class="week" role="row">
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
    </section>

    <h2 class="day-title" aria-live="polite">{{ dayTitle }}</h2>
    <template v-for="item in calendar.selectedItems.value" :key="item.id">
      <button v-if="isMission(item)" type="button" class="ph-card" @click="emit('open', item)">
        <span class="ph-seal" :class="sealClass(item)" aria-hidden="true">
          {{ item.done ? '✓' : `P${Number(item.task?.priority) || 1}` }}
        </span>
        <span class="ph-card-text">
          <span class="ph-card-title">{{ item.title }}</span>
          <span class="ph-card-meta">
            <span v-if="isLate(item)" class="is-late">Atrasada · </span>{{ details(item) }}
          </span>
        </span>
      </button>
      <button v-else-if="item.commitment" type="button" class="ph-card" @click="emit('open', item)">
        <span class="ph-seal is-commitment" aria-hidden="true">◷</span>
        <span class="ph-card-text">
          <span class="ph-card-title">{{ item.commitment.name }}</span>
          <span class="ph-card-meta">Compromisso · {{ commitmentHours(item.commitment) }}</span>
        </span>
      </button>
      <button v-else-if="item.due" type="button" class="ph-card" @click="emit('open', item)">
        <span class="ph-seal is-due" aria-hidden="true">{{ DUE_KINDS[item.due.kind].icon }}</span>
        <span class="ph-card-text">
          <span class="ph-card-title">{{ item.due.name }}</span>
          <span class="ph-card-meta">Vencimento · {{ DUE_KINDS[item.due.kind].title }}</span>
        </span>
      </button>
      <p v-else class="day-mark" :style="{ borderLeftColor: item.color || '#ffd98a' }">
        {{ item.title }}
      </p>
    </template>
    <p v-if="!calendar.selectedItems.value.length" class="ph-empty">Nada marcado para este dia.</p>

    <button type="button" class="ph-btn add" @click="emit('add')">+ Compromisso</button>
    <div class="calendar-actions">
      <button type="button" class="ph-btn is-wood" @click="openDueItems()">Vencimentos</button>
      <button type="button" class="ph-btn is-wood" @click="openWeeklyReview">Revisão da semana</button>
    </div>
  </PhoneRoom>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import PhoneRoom from '~/components/phone/PhoneRoom.vue';
import { openDueItems } from '~/composables/useDueItems';
import { DUE_KINDS } from '~/composables/utils/dueItems';
import { openWeeklyReview } from '~/composables/ui/useWeeklyReviewDialog';
import CalendarFilters from '~/features/calendar/components/CalendarFilters.vue';
import {
  MONTHS,
  WEEKDAYS,
  commitmentHours,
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

const STATUS: Record<string, string> = { doing: 'Em combate', review: 'Em revisão', done: 'Cumprida' };

/** "Dezembro"; o ano só aparece quando não é o de hoje */
const title = computed(() => {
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
