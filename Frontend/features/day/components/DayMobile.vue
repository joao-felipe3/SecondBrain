<template>
  <div class="mobile">
    <header class="top">
      <button type="button" class="back" aria-label="Voltar ao saguão" @click="$emit('back')">🏛️</button>
      <button type="button" class="step" aria-label="Dia anterior" @click="day.go(-1)">‹</button>
      <h1 class="title" aria-live="polite">{{ title }}</h1>
      <button type="button" class="step" aria-label="Dia seguinte" @click="day.go(1)">›</button>
    </header>

    <DayBudgetSheet
      :budget="day.budget.value"
      :planned="day.planned.value"
      :overcommit="day.overcommit.value"
      :day-factor="day.dayFactor.value"
      :energy="day.energyFit.value"
      roomy
      class="budget"
    />

    <section v-if="day.anchors.value.length" class="block" aria-label="Âncoras do dia">
      <h2 class="heading">Âncoras</h2>
      <ul class="list">
        <li
          v-for="anchor in day.anchors.value"
          :key="anchor.blockId"
          class="row"
          :class="`is-${anchor.status}`"
        >
          <span>{{ clock(anchor.start) }} · {{ anchor.name }}</span>
          <button type="button" class="act" @click="$emit('open-anchor', anchor.blockId)">
            Tarefas{{ anchor.stack.length ? ` (${anchor.stack.length})` : '' }}
          </button>
          <button
            type="button"
            class="act"
            :disabled="anchor.status === 'done'"
            @click="$emit('complete-anchor', anchor.blockId)"
          >
            {{ anchor.status === 'done' ? 'Feita' : 'Aconteceu' }}
          </button>
        </li>
      </ul>
    </section>

    <section class="block" aria-label="Janelas livres">
      <h2 class="heading">Janelas livres</h2>
      <p v-if="!day.windows.value.length" class="note">Sem janela livre neste dia.</p>
      <ul class="list">
        <li
          v-for="(window, index) in day.windows.value"
          v-show="window.minutes || day.chipsIn(index).length"
          :key="index"
          class="window"
          :class="{ 'is-target': selected !== null }"
        >
          <button type="button" class="window-head" @click="$emit('pick-window', index)">
            {{ clock(window.start) }}–{{ clock(window.end) }} · {{ day.used(index) }}/{{
              window.minutes
            }}
            min
            <span v-if="window.fit === 'manager'" class="badge">curta</span>
          </button>
          <ol class="queue" v-day-sortable="sortable" :data-zone="index">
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

    <section class="block" aria-label="Missões para distribuir">
      <h2 class="heading">Missões</h2>
      <p v-if="!day.tray.value.length" class="note">Todas as missões do dia já têm janela.</p>
      <div v-day-sortable="sortable" class="chips" data-zone="tray">
        <button
          v-for="chip in day.tray.value"
          :key="chip.id"
          type="button"
          class="chip"
          :data-chip="chip.id"
          :class="{ 'is-selected': selected === chip.id }"
          :aria-pressed="selected === chip.id"
          @click="$emit('select', chip.id)"
        >
          {{ chip.name }} · {{ chip.minutes }}min
        </button>
      </div>
      <button type="button" class="distribute" @click="$emit('distribute')">Distribuir dia</button>
      <button
        v-if="day.isToday.value && Object.keys(day.placed.value).length"
        type="button"
        class="distribute"
        @click="$emit('reschedule')"
      >
        Atrasei, reorganizar
      </button>
      <button type="button" class="distribute" @click="$emit('close-day')">Encerrar o dia</button>
      <button type="button" class="distribute" @click="$emit('open-insights')">Diário</button>
      <button type="button" class="distribute" @click="$emit('edit-routine')">Rotina</button>
    </section>
  </div>
</template>

<script setup lang="ts">
import { clock } from '~/composables/utils/dayAllocation';
import DayBudgetSheet from '~/features/day/components/DayBudgetSheet.vue';
import type { useDay } from '~/features/day/composables/useDay';
import { vDaySortable, type DaySortableOptions } from '~/features/day/composables/vDaySortable';

defineProps<{
  day: ReturnType<typeof useDay>;
  title: string;
  selected: string | null;
  sortable: DaySortableOptions;
}>();
defineEmits<{
  (e: 'select', id: string): void;
  (e: 'move', chipId: string, index: number, position: number): void;
  (e: 'reschedule'): void;
  (e: 'pick-window', index: number): void;
  (e: 'complete-anchor', blockId: string): void;
  (e: 'distribute'): void;
  (e: 'close-day'): void;
  (e: 'open-anchor', blockId: string): void;
  (e: 'open-insights'): void;
  (e: 'edit-routine'): void;
  (e: 'back'): void;
}>();
</script>

<style scoped>
.mobile {
  position: absolute;
  inset: 0;
  overflow-y: auto;
  padding: 0.75rem 0.75rem 5rem;
  background: linear-gradient(180deg, #2a160b, #14090500 140%), #1a0d06;
  color: #f3dcaa;
}
.top {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.title {
  flex: 1;
  margin: 0;
  text-align: center;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.1rem;
  color: #f3d27a;
}
.back,
.step {
  flex: 0 0 auto;
  font-size: 1.1rem;
  width: 2.5rem;
  height: 2.5rem;
  border: 2px solid #3a1c08;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #f2d58a, #b0851f 62%, #6b4a10);
  color: #2e1606;
  font-size: 1.3rem;
  font-weight: 700;
}
.mobile .budget {
  height: auto;
  font-size: 0.95rem;
  margin: 0.75rem 0;
  padding: 0.6rem;
  border-radius: 0.5rem;
  background: #e8cf9a;
  color: #3d1f08;
}
.mobile .budget :deep(.title) {
  font-size: 1.05rem;
}
.mobile .budget :deep(.note) {
  font-size: 0.85rem;
}
.block {
  margin-top: 1rem;
}
.heading {
  margin: 0 0 0.4rem;
  font-size: 0.95rem;
  color: #f3d27a;
}
.list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.row,
.window {
  padding: 0.5rem 0.6rem;
  border: 1px dashed #b0851f;
  border-radius: 0.4rem;
  background: rgba(255, 240, 200, 0.08);
}
.row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.row > span {
  flex: 1;
}
.row.is-done {
  opacity: 0.7;
}
.window.is-target {
  background: rgba(253, 224, 71, 0.15);
}
.window-head,
.act,
.distribute {
  min-height: 2.5rem;
  padding: 0.3rem 0.7rem;
  border: 1px solid #5a3510;
  border-radius: 0.4rem;
  background: #c8923a;
  color: #2a1204;
  font-size: 0.9rem;
}
.window-head {
  width: 100%;
  text-align: left;
}
.badge {
  margin-left: 0.4rem;
  font-size: 0.75rem;
  opacity: 0.8;
}
.queue {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  min-height: 0.5rem;
  margin: 0.3rem 0 0;
  padding: 0;
  list-style: none;
}
.placed {
  display: flex;
  align-items: center;
  gap: 0.3rem;
}
.placed-name {
  flex: 1;
  min-width: 0;
  min-height: 2.2rem;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.tool {
  min-width: 2.2rem;
  min-height: 2.2rem;
  border: 1px solid #5a3510;
  border-radius: 0.3rem;
  background: #f3dcaa;
  color: #2a1204;
}
.tool:disabled {
  opacity: 0.35;
}
.drag-ghost {
  opacity: 0.5;
}
.placed,
.chip {
  margin: 0.3rem 0.3rem 0 0;
  padding: 0.4rem 0.7rem;
  min-height: 2.5rem;
  border: 1px solid #5a3510;
  border-radius: 0.4rem;
  background: #e0b062;
  color: #2a1204;
  font-size: 0.9rem;
}
.placed.is-selected,
.chip.is-selected {
  background: #fde047;
  outline: 2px solid #8a5a10;
}
.distribute {
  margin-top: 0.75rem;
  width: 100%;
}
.note {
  margin: 0;
  font-size: 0.85rem;
  font-style: italic;
  opacity: 0.8;
}
</style>
