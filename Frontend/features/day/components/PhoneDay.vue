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

<style scoped>
.day-steps {
  display: flex;
}

.day-steps .ph-icon-btn {
  font-size: 1.9rem;
}

.away {
  margin: 0 0 12px;
  padding: 12px 14px;
}

.week {
  --wp-target: 44px;
  margin: 0 0 12px;
  padding: 10px 14px 4px;
  font-size: 0.94rem;
}

.plan-line {
  width: 100%;
  min-height: 48px;
  margin-top: 8px;
  padding: 8px 14px;
  font: inherit;
  font-size: 0.94rem;
  font-weight: 600;
  text-align: left;
}

.budget {
  padding: 0 14px;
}

.budget-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 48px;
  font-size: 0.94rem;
  font-weight: 600;
  list-style: none;
}

.budget-head::-webkit-details-marker {
  display: none;
}

.budget-more {
  font-size: 1.4rem;
}

.budget[open] .budget-more {
  transform: rotate(90deg);
}

.budget-rows {
  height: auto;
  padding-bottom: 14px;
  font-size: 0.94rem;
  line-height: 1.6;
}

.budget-rows :deep(.title) {
  display: none;
}

.budget-rows :deep(.note) {
  font-size: 0.85rem;
}

.budget-rows :deep(.state) {
  margin-top: 8px;
}

/* a fita para logo abaixo do título encolhido */
.tray {
  position: sticky;
  top: var(--head-min);
  z-index: 4;
  margin: 0 -14px;
  padding: 0 14px 10px;
  background: #24160e;
}

.heading {
  margin: 0;
  padding: 14px 0 8px;
  color: #ffd98a;
  font-size: 0.94rem;
  font-weight: 600;
}

.note {
  color: #dcc6a0;
  font-size: 0.88rem;
}

.quest {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  max-width: 210px;
  padding: 6px 14px;
  border-color: #6d4a30;
  border-radius: 8px;
  background: linear-gradient(#f7e9c9, #ead3a3);
  color: #2d1a0c;
  text-align: left;
}

.quest-name {
  overflow: hidden;
  max-width: 100%;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.quest-min {
  font-size: 0.8rem;
  opacity: 0.85;
}

.list {
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.window {
  padding: 4px 12px 8px;
}

.window.is-target {
  outline: 3px solid #ffd98a;
}

.window-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 2px 10px;
  width: 100%;
  min-height: 44px;
  color: inherit;
  font-size: 0.94rem;
  text-align: left;
}

.window-head > span {
  color: #5b3d22;
  font-size: 0.85rem;
}

.queue {
  display: grid;
  gap: 6px;
  min-height: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.placed {
  display: flex;
  align-items: center;
  padding-left: 10px;
  border-radius: 6px;
  background: #d9b67a;
}

.placed.is-selected {
  outline: 2px solid #6b1a10;
}

.placed-name {
  flex: 1;
  min-width: 0;
  min-height: 44px;
  padding: 6px 0;
  color: inherit;
  font-size: 0.9rem;
  text-align: left;
  overflow-wrap: anywhere;
}

.tool {
  flex: none;
  width: 40px;
  min-height: 44px;
  color: #3b220f;
  font-size: 1rem;
}

.tool:disabled {
  opacity: 0.3;
}

.commitment {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 10px;
  padding: 10px 12px;
  font-size: 0.94rem;
  overflow-wrap: anywhere;
}

.anchor {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  padding: 10px 12px;
}

.anchor.has-skip {
  grid-template-columns: 1.2fr 0.8fr 1.1fr;
}
.anchor.has-skip .ph-btn {
  padding-inline: 6px;
}

.anchor-name {
  grid-column: 1 / -1;
  font-size: 0.94rem;
  font-weight: 600;
}

.anchor.is-done,
.anchor.is-skipped {
  opacity: 0.75;
}

.more {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-top: 18px;
}

.late-btn {
  grid-column: 1 / -1;
}

.dock {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.drag-ghost {
  opacity: 0.5;
}
</style>
