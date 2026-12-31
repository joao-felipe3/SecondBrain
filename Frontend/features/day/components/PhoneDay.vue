<!--
  Meu dia no celular: quanto há de tempo livre, as missões sem horário numa fita que fica à mão e, embaixo, o dia em
  ordem de relógio (rotina, compromissos, âncoras e janelas). Tocar na missão e depois na janela (ou segurar e
  arrastar) coloca uma na outra.
-->
<template>
  <PhoneRoom
    class="day-room-phone"
    art="day-room"
    art-pos="center top"
    eyebrow="Gabinete do Dia"
    :title="title"
    :time-mood="mood"
  >
    <template #ambient><PhoneDayStage /></template>
    <template #status>
      <span class="day-steps">
        <button type="button" class="ph-icon-btn" aria-label="Dia anterior" @click="day.go(-1)">
          ‹
        </button>
        <button
          v-if="!day.isToday.value"
          type="button"
          class="ph-icon-btn day-today"
          @click="day.goToday()"
        >
          Hoje
        </button>
        <button type="button" class="ph-icon-btn" aria-label="Dia seguinte" @click="day.go(1)">›</button>
      </span>
    </template>

    <!-- a sugestão do dia, quando há uma à espera -->
    <slot />

    <p v-if="day.plan.value.away" class="ph-paper away">
      Você está fora até {{ shortDay(day.plan.value.away.to) }}. Nada vence nem é cobrado.
    </p>

    <PhoneDayNow
      v-if="summary"
      :day="day"
      :state="state"
      :minute="now!"
      :entries="agenda"
      :can-distribute="canDistribute"
      :can-reschedule="hasPlaced"
      @full-day="$emit('view', 'day')"
      @distribute="distributeAndShow"
      @close-day="$emit('close-day')"
      @reschedule="$emit('reschedule')"
      @open-plan="$emit('open-plan')"
      @open-anchor="$emit('open-anchor', $event)"
      @complete-anchor="$emit('complete-anchor', $event)"
      @skip-anchor="$emit('skip-anchor', $event)"
    />

    <template v-else>
      <button v-if="hasSummary" type="button" class="back-now" @click="$emit('view', 'now')">
        ‹ Resumo
      </button>

      <WeekPriorities class="ph-paper week" />

      <!-- sem rotina, o "livre" seria só o tempo acordado: não diz nada -->
      <details v-if="day.budget.value?.hasRoutine" class="ph-paper budget">
        <summary class="budget-head">
          <!-- dentro do summary: fechado, o details esconde o resto -->
          <PhoneHallFiligree
            v-for="corner in CORNERS"
            :key="corner"
            kind="page-corner"
            class="corner"
            :class="`is-${corner}`"
          />
          <span class="budget-text">
            <strong>{{ freeText }} livres</strong>
            <span>{{ plannedText }}</span>
          </span>
          <span class="budget-more" aria-hidden="true">›</span>
          <span class="budget-meter" aria-hidden="true">
            <span :class="`is-${day.overcommit.value.state}`" :style="{ width: `${plannedPercent}%` }" />
          </span>
        </summary>
        <DayBudgetSheet
          class="budget-rows"
          :budget="day.budget.value"
          :planned="day.planned.value"
          :overcommit="day.overcommit.value"
          :day-factor="day.dayFactor.value"
          :light-week="day.lightWeek.value"
          :recovery-day="day.recoveryDay.value"
          :energy="day.energyFit.value"
          roomy
        />
      </details>

      <CyclePlanLine class="ph-paper plan-line" @open="$emit('open-plan')" />
      <WeekFitLine class="ph-paper plan-line" @open="$emit('open-plan')" />
      <HeldHeavyLine class="ph-paper plan-line" :light="day.plan.value.lightDay" />
      <RecoveryDayLine
        class="ph-paper plan-line"
        :cycle-day="day.plan.value.cycleDay"
        :light="day.plan.value.lightDay"
      />
      <TrainingDayLine class="ph-paper plan-line" :training="day.plan.value.trainingDay" />

      <section
        class="tray"
        :class="{ 'is-empty': !day.tray.value.length }"
        aria-label="Missões para distribuir"
      >
        <div class="heading-row">
          <h2 class="heading">{{ trayTitle }}</h2>
          <PhoneHallFiligree kind="section-scroll" class="heading-scroll" />
          <span class="heading-rule" aria-hidden="true" />
        </div>
        <p v-if="!day.tray.value.length" class="note">{{ emptyTray }}</p>
        <div v-day-sortable="traySortable" class="ph-chips" data-zone="tray">
          <PhoneDayQuest
            v-for="chip in day.tray.value"
            :key="chip.id"
            :chip="chip"
            :selected="selected === chip.id"
            @click="$emit('select', chip.id)"
          />
        </div>
      </section>

      <section aria-label="Linha do dia">
        <div class="agenda-head">
          <h2 class="heading">Seu dia</h2>
          <PhoneHallFiligree kind="section-scroll" class="heading-scroll" />
          <span class="heading-rule" aria-hidden="true" />
          <button type="button" class="routine-link" @click="$emit('edit-routine')">Rotina ›</button>
        </div>

        <p v-if="!day.budget.value" class="note">
          {{ offline ? 'As janelas aparecem quando a conexão voltar.' : 'Lendo o dia…' }}
        </p>
        <div v-else-if="!day.budget.value.hasRoutine" class="no-routine">
          <p class="note">Monte a sua rotina para ver os horários livres de cada dia.</p>
          <button type="button" class="ph-btn is-wood" @click="$emit('edit-routine')">
            Montar rotina
          </button>
        </div>
        <p v-else-if="!day.windows.value.length" class="note">Sem janela livre neste dia.</p>

        <ol class="agenda">
          <template v-for="entry in agenda" :key="entry.key">
            <li v-if="entry.key === nextKey" class="now-line">
              <span>agora · {{ clock(now!) }}</span>
            </li>
            <li class="slot" :class="[`is-${entry.type}`, { 'is-past': isPast(entry) }]">
              <span class="slot-time">
                {{ clock(entry.start) }}
                <PhoneDayMark
                  :entry="entry"
                  :quests="entry.type === 'window' ? day.chipsIn(entry.index).length : 0"
                />
              </span>
              <PhoneDayWindow
                v-if="entry.type === 'window'"
                :window="entry.window"
                :past="isPast(entry)"
                :index="entry.index"
                :chips="day.chipsIn(entry.index)"
                :used="day.used(entry.index)"
                :pending="pending"
                :selected="selected"
                :sortable="sortable"
                @pick="$emit('pick-window', entry.index)"
                @select="$emit('select', $event)"
                @move="(chipId, position) => $emit('move', chipId, entry.index, position)"
                @remove="day.unassign($event)"
              />
              <PhoneDayAnchor
                v-else-if="entry.type === 'anchor'"
                :anchor="entry.anchor"
                :future="day.isFuture.value"
                @complete="$emit('complete-anchor', entry.anchor.blockId)"
                @skip="$emit('skip-anchor', entry.anchor.blockId)"
                @open="$emit('open-anchor', entry.anchor.blockId)"
              />
              <p v-else class="routine-block">
                <strong>{{ entry.name }}</strong>
                <span>até {{ clock(entry.end) }}</span>
              </p>
            </li>
          </template>
          <li v-if="isAfterAll" class="now-line">
            <span>agora · {{ clock(now!) }}</span>
          </li>
        </ol>
      </section>

      <button
        v-if="day.isToday.value && hasPlaced"
        type="button"
        class="ph-btn is-wood late-btn"
        @click="$emit('reschedule')"
      >
        Atrasei, reorganizar
      </button>
    </template>

    <template v-if="!summary" #dock>
      <div class="dock">
        <button type="button" class="ph-btn is-wood" @click="$emit('close-day')">Encerrar o dia</button>
        <PhoneHeroButton class="distribute" :disabled="!canDistribute" @click="$emit('distribute')">
          Distribuir dia
        </PhoneHeroButton>
      </div>
    </template>
  </PhoneRoom>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { offline } from '~/composables/offline/connection';
import PhoneHeroButton from '~/components/phone/PhoneHeroButton.vue';
import PhoneRoom from '~/components/phone/PhoneRoom.vue';
import { clock } from '~/composables/utils/dayAllocation';
import type { NowState } from '~/composables/utils/dayNow';
import { shortDay } from '~/composables/utils/waiting';
import { minutesText } from '~/features/tasks/composables/taskRow';
import DayBudgetSheet from '~/features/day/components/DayBudgetSheet.vue';
import PhoneDayAnchor from '~/features/day/components/PhoneDayAnchor.vue';
import PhoneDayNow from '~/features/day/components/PhoneDayNow.vue';
import PhoneDayStage from '~/features/day/components/PhoneDayStage.vue';
import PhoneDayMark from '~/features/day/components/PhoneDayMark.vue';
import PhoneDayQuest from '~/features/day/components/PhoneDayQuest.vue';
import PhoneHallFiligree from '~/features/hall/components/PhoneHallFiligree.vue';
import PhoneDayWindow from '~/features/day/components/PhoneDayWindow.vue';
import CyclePlanLine from '~/features/mirror/components/CyclePlanLine.vue';
import RecoveryDayLine from '~/features/mirror/components/RecoveryDayLine.vue';
import TrainingDayLine from '~/features/training/components/TrainingDayLine.vue';
import WeekPriorities from '~/features/planning/components/WeekPriorities.vue';
import HeldHeavyLine from '~/features/durability/components/HeldHeavyLine.vue';
import WeekFitLine from '~/features/mirror/components/WeekFitLine.vue';
import type { useDay } from '~/features/day/composables/useDay';
import { vDaySortable, type DaySortableOptions } from '~/features/day/composables/vDaySortable';
import { dayAgenda, type AgendaEntry } from '~/features/day/utils/dayAgenda';

const props = defineProps<{
  day: ReturnType<typeof useDay>;
  title: string;
  /** Minuto do dia, só quando o dia mostrado é hoje. */
  now: number | null;
  selected: string | null;
  /** A preferência é pelo resumo (o "agora", que só existe hoje). */
  nowView: boolean;
  state: NowState;
  sortable: DaySortableOptions;
  traySortable: DaySortableOptions;
}>();
const emit = defineEmits<{
  (e: 'view', view: 'now' | 'day'): void;
  (e: 'select', id: string): void;
  (e: 'move', chipId: string, index: number, position: number): void;
  (e: 'reschedule'): void;
  (e: 'pick-window', index: number): void;
  (e: 'complete-anchor' | 'skip-anchor', blockId: string): void;
  (e: 'distribute'): void;
  (e: 'close-day'): void;
  (e: 'open-anchor', blockId: string): void;
  (e: 'open-plan'): void;
  (e: 'edit-routine'): void;
}>();

const agenda = computed(() =>
  dayAgenda(
    props.day.budget.value?.fixed ?? [],
    props.day.windows.value,
    props.day.anchors.value,
    (index) => props.day.chipsIn(index).length > 0,
  ),
);
const CORNERS = ['tl', 'tr', 'bl', 'br'] as const;

const mood = computed(() => {
  const hour = props.now === null ? new Date().getHours() : Math.floor(props.now / 60);
  if (hour < 12) return 'morning';
  return hour < 18 ? 'afternoon' : 'night';
});

/** O fio do "agora" vai antes do que ainda não começou. */
const nextKey = computed(() =>
  props.now === null ? undefined : agenda.value.find((entry) => entry.start > props.now!)?.key,
);
const isAfterAll = computed(
  () => props.now !== null && agenda.value.length > 0 && nextKey.value === undefined,
);
/** A âncora não se apaga: a que ficou sem resposta ainda pede uma. */
function isPast(entry: AgendaEntry): boolean {
  if (props.now === null || entry.type === 'anchor') return false;
  return (entry.type === 'window' ? entry.window.end : entry.end) <= props.now;
}
const pending = computed(() => props.day.chips.value.find((chip) => chip.id === props.selected) ?? null);

const freeText = computed(() => minutesText(props.day.budget.value?.freeMinutes ?? 0) || '0 min');
const STATE = { comfortable: 'folgado', tight: 'apertado', over: 'passou do tempo livre' } as const;
const plannedText = computed(() => {
  const planned = minutesText(props.day.planned.value);
  if (!planned) return 'nada planejado ainda';
  return `${planned} no plano · ${STATE[props.day.overcommit.value.state]}`;
});
const plannedPercent = computed(() => {
  const free = props.day.budget.value?.freeMinutes ?? 0;
  return free > 0 ? Math.min(100, Math.round((props.day.planned.value / free) * 100)) : 0;
});

const trayTitle = computed(() => {
  if (props.selected) return 'Agora toque na janela';
  return props.day.chips.value.length ? `Sem horário · ${props.day.tray.value.length}` : 'Missões';
});
const emptyTray = computed(() => {
  if (props.day.chips.value.length) return 'Todas as missões do dia já têm janela.';
  return offline.value
    ? 'As missões aparecem quando a conexão voltar.'
    : 'Nenhuma missão no plano deste dia.';
});
const canDistribute = computed(() => !!props.day.chips.value.length && !!props.day.windows.value.length);
/** Sem rotina ou sem janela não há o que resumir: fica o dia inteiro, que explica o porquê. */
const hasSummary = computed(
  () =>
    props.day.isToday.value && !!props.day.budget.value?.hasRoutine && !!props.day.windows.value.length,
);
const summary = computed(() => props.nowView && props.now !== null && hasSummary.value);
const hasPlaced = computed(() => Object.keys(props.day.placed.value).length > 0);
/** Quem distribui quer ver onde cada missão caiu. */
function distributeAndShow() {
  emit('distribute');
  emit('view', 'day');
}
</script>

<style scoped src="./PhoneDay.css"></style>
