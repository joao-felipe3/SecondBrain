<!--
  Meu dia no celular: em cima as missões sem horário, numa fita que fica à mão enquanto as janelas do dia rolam
  embaixo. Tocar na missão e depois na janela (ou segurar e arrastar) coloca uma na outra.
-->
<template>
  <PhoneRoom art="day" :title="title">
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

    <WeekPriorities class="ph-paper week" />

    <details class="ph-paper budget">
      <summary class="budget-head">
        <span>{{ budgetText }}</span>
        <span class="budget-more" aria-hidden="true">›</span>
      </summary>
      <DayBudgetSheet
        class="budget-rows"
        :budget="day.budget.value"
        :planned="day.planned.value"
        :overcommit="day.overcommit.value"
        :day-factor="day.dayFactor.value"
        :light-week="day.lightWeek.value"
        :energy="day.energyFit.value"
        roomy
      />
    </details>

    <CyclePlanLine class="ph-paper plan-line" @open="$emit('open-plan')" />
    <WeekFitLine class="ph-paper plan-line" @open="$emit('open-plan')" />
    <HeldHeavyLine class="ph-paper plan-line" :light="day.plan.value.lightDay" />

    <section class="tray" aria-label="Missões para distribuir">
      <h2 class="heading">
        {{
          selected ? 'Agora toque na janela onde ela entra' : `Sem horário · ${day.tray.value.length}`
        }}
      </h2>
      <p v-if="!day.tray.value.length" class="note">Todas as missões do dia já têm janela.</p>
      <div v-day-sortable="traySortable" class="ph-chips" data-zone="tray">
        <button
          v-for="chip in day.tray.value"
          :key="chip.id"
          type="button"
          class="ph-chip quest"
          :data-chip="chip.id"
          :aria-pressed="selected === chip.id"
          @click="$emit('select', chip.id)"
        >
          <span class="quest-name">
            <span v-if="chip.lockedBy" aria-hidden="true">🔒 </span>{{ chip.name }}
          </span>
          <span class="quest-min">
            {{ minutesText(chip.minutes)
            }}<template v-if="chip.lockedBy"> · disponível após {{ chip.lockedBy }}</template>
          </span>
        </button>
      </div>
    </section>

    <section aria-label="Janelas livres">
      <h2 class="heading">Janelas livres</h2>
      <p v-if="!day.windows.value.length" class="note">Sem janela livre neste dia.</p>
      <ul class="list">
        <li
          v-for="(window, index) in day.windows.value"
          v-show="window.minutes || day.chipsIn(index).length"
          :key="index"
          class="ph-paper window"
          :class="{ 'is-target': selected !== null && takes(window) }"
        >
          <button
            type="button"
            class="window-head"
            :disabled="selected === null || !takes(window)"
            @click="$emit('pick-window', index)"
          >
            <strong>{{ clock(window.start) }} às {{ clock(window.end) }}</strong>
            <span>
              <template v-if="!takes(window)">{{ minutesText(window.minutes) }} · respiro</template>
              <template v-else>
                {{ minutesText(usedOf(window, index)) || '0 min' }} de {{ minutesText(window.minutes) }}
                <template v-if="window.fit === 'manager'"> · curta</template>
              </template>
            </span>
          </button>
          <div v-if="takes(window)" class="window-meter" aria-hidden="true">
            <span
              class="window-meter-fill"
              :class="meterClass(window, index)"
              :style="{ width: `${fillPercent(window, index)}%` }"
            />
          </div>
          <ol v-day-sortable="sortable" class="queue" :data-zone="index">
            <li
              v-for="(chip, k) in day.chipsIn(index)"
              :key="chip.id"
              class="placed"
              :class="{ 'is-selected': selected === chip.id }"
              :data-chip="chip.id"
            >
              <button
                type="button"
                class="placed-name"
                :aria-pressed="selected === chip.id"
                @click="$emit('select', chip.id)"
              >
                {{ chip.name }}
              </button>
              <button
                type="button"
                class="tool"
                :disabled="k === 0"
                :aria-label="`Fazer ${chip.name} antes`"
                @click="$emit('move', chip.id, index, k - 1)"
              >
                ↑
              </button>
              <button
                type="button"
                class="tool"
                :disabled="k === day.chipsIn(index).length - 1"
                :aria-label="`Fazer ${chip.name} depois`"
                @click="$emit('move', chip.id, index, k + 1)"
              >
                ↓
              </button>
              <button
                type="button"
                class="tool"
                :aria-label="`Tirar ${chip.name} da janela`"
                @click="day.unassign(chip.id)"
              >
                ✕
              </button>
            </li>
          </ol>
        </li>
      </ul>
    </section>

    <section v-if="commitments.length" aria-label="Compromissos do dia">
      <h2 class="heading">Compromissos</h2>
      <ul class="list">
        <li v-for="item in commitments" :key="item.blockId" class="ph-paper commitment">
          <strong>{{ clock(item.start) }} às {{ clock(item.end) }}</strong>
          <span>{{ item.name }}</span>
        </li>
      </ul>
    </section>

    <section v-if="day.anchors.value.length" aria-label="Âncoras do dia">
      <h2 class="heading">Âncoras</h2>
      <ul class="list">
        <li
          v-for="anchor in day.anchors.value"
          :key="anchor.blockId"
          class="ph-paper anchor"
          :class="[`is-${anchor.status}`, { 'has-skip': !day.isFuture.value && canSkipAnchor(anchor) }]"
        >
          <span class="anchor-name">{{ clock(anchor.start) }} · {{ anchor.name }}</span>
          <button type="button" class="ph-btn is-outline" @click="$emit('open-anchor', anchor.blockId)">
            Tarefas{{ anchor.stack.length ? ` (${anchor.stack.length})` : '' }}
          </button>
          <button
            v-if="!day.isFuture.value && canSkipAnchor(anchor)"
            type="button"
            class="ph-btn is-outline"
            @click="$emit('skip-anchor', anchor.blockId)"
          >
            Pulei
          </button>
          <button
            v-if="!day.isFuture.value"
            type="button"
            class="ph-btn"
            :disabled="isAnsweredAnchor(anchor)"
            @click="$emit('complete-anchor', anchor.blockId)"
          >
            {{ ANSWER[anchor.status] ?? 'Aconteceu' }}
          </button>
        </li>
      </ul>
    </section>

    <div class="more">
      <button
        v-if="day.isToday.value && Object.keys(day.placed.value).length"
        type="button"
        class="ph-btn is-wood late-btn"
        @click="$emit('reschedule')"
      >
        Atrasei, reorganizar
      </button>
      <button type="button" class="ph-btn is-wood" @click="$emit('edit-routine')">Rotina</button>
    </div>

    <template #dock>
      <div class="dock">
        <button type="button" class="ph-btn is-wood" @click="$emit('close-day')">Encerrar o dia</button>
        <button type="button" class="ph-btn" @click="$emit('distribute')">Distribuir dia</button>
      </div>
    </template>
  </PhoneRoom>
</template>

<script setup lang="ts">
import { offline } from '~/composables/offline/connection';
import { computed } from 'vue';
import PhoneRoom from '~/components/phone/PhoneRoom.vue';
import {
  MISSION_WINDOW_MINUTES,
  clock,
  roomOf,
  type DayWindow,
} from '~/composables/utils/dayAllocation';
import { canSkipAnchor, isAnsweredAnchor } from '~/composables/utils/anchorStack';
import { shortDay } from '~/composables/utils/waiting';
import { minutesText } from '~/features/tasks/composables/taskRow';
import DayBudgetSheet from '~/features/day/components/DayBudgetSheet.vue';
import CyclePlanLine from '~/features/mirror/components/CyclePlanLine.vue';
import WeekPriorities from '~/features/planning/components/WeekPriorities.vue';
import HeldHeavyLine from '~/features/durability/components/HeldHeavyLine.vue';
import WeekFitLine from '~/features/mirror/components/WeekFitLine.vue';
import type { AnchorDayItem, useDay } from '~/features/day/composables/useDay';
import { vDaySortable, type DaySortableOptions } from '~/features/day/composables/vDaySortable';

const props = defineProps<{
  day: ReturnType<typeof useDay>;
  title: string;
  selected: string | null;
  sortable: DaySortableOptions;
  traySortable: DaySortableOptions;
}>();
defineEmits<{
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

const ANSWER: Partial<Record<AnchorDayItem['status'], string>> = { done: 'Feita', skipped: 'Pulada' };

/** A janela menor que um pomodoro é um respiro: aparece, mas não recebe missão. */
const takes = (window: DayWindow) => window.minutes >= MISSION_WINDOW_MINUTES;
/** Um pomodoro numa janela de 26 min a enche: nada de "30 min de 26 min". */
const usedOf = (window: DayWindow, index: number) => {
  const used = props.day.used(index);
  return used <= roomOf(window.minutes) ? Math.min(used, window.minutes) : used;
};
const fillPercent = (window: DayWindow, index: number) =>
  window.minutes > 0 ? Math.min(100, Math.round((usedOf(window, index) / window.minutes) * 100)) : 0;
const meterClass = (window: DayWindow, index: number) => {
  const ratio = window.minutes > 0 ? usedOf(window, index) / window.minutes : 0;
  if (ratio > 1) return 'is-over';
  if (ratio >= 0.8) return 'is-tight';
  return '';
};

const commitments = computed(
  () => props.day.budget.value?.fixed.filter((block) => block.isCommitment) ?? [],
);

const STATE = { comfortable: 'folgado', tight: 'apertado', over: 'passou do tempo livre' } as const;
const budgetText = computed(() => {
  const budget = props.day.budget.value;
  if (!budget) return offline.value ? 'A rotina aparece com a conexão' : 'Lendo a rotina do dia…';
  const planned = minutesText(props.day.planned.value) || 'Nada';
  const free = minutesText(budget.freeMinutes) || '0 min';
  return `${planned} de ${free} livres · ${STATE[props.day.overcommit.value.state]}`;
});
</script>

<style scoped src="./PhoneDay.css"></style>
