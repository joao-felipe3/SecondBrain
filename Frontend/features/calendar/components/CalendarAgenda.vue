<template>
  <div class="agenda">
    <div class="tabs" role="tablist" aria-label="Agenda">
      <button
        v-for="tab in TABS"
        :key="tab.id"
        type="button"
        role="tab"
        class="tab"
        :class="{ 'is-active': calendar.agendaTab.value === tab.id }"
        :aria-selected="calendar.agendaTab.value === tab.id"
        @click="calendar.showAgenda(tab.id)"
      >
        {{ tab.label }}
      </button>
    </div>

    <div class="list" role="tabpanel">
      <template v-if="calendar.agendaTab.value === 'day'">
        <h3 class="heading">{{ calendar.selectedLabel.value }}</h3>
        <ul v-if="calendar.selectedItems.value.length" class="notes">
          <li v-for="(item, index) in calendar.selectedItems.value" :key="item.id">
            <AgendaNote
              :item="item"
              :tilt="index"
              :stamped="calendar.stamped.value.includes(item.id)"
              @pointerdown="startDrag($event, item)"
              @open="onOpen(item)"
            />
          </li>
        </ul>
        <p v-else class="empty">Nada marcado para este dia.</p>
        <div class="adds">
          <button type="button" class="add" @click="emit('add')">+ Compromisso</button>
          <button type="button" class="add" @click="openDueItems()">Vencimentos</button>
        </div>
      </template>

      <AgendaPlan v-else-if="calendar.agendaTab.value === 'plan'" :day="calendar.selected.value" />

      <template v-else>
        <section v-for="group in calendar.upcoming.value" :key="group.day" class="group">
          <h3 class="heading">{{ group.label }}</h3>
          <ul class="notes">
            <li v-for="(item, index) in group.items" :key="item.id">
              <AgendaNote
                :item="item"
                :tilt="index"
                :stamped="calendar.stamped.value.includes(item.id)"
                @pointerdown="startDrag($event, item)"
                @open="onOpen(item)"
              />
            </li>
          </ul>
        </section>
        <p v-if="!calendar.upcoming.value.length" class="empty">Nada marcado para os próximos dias.</p>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { CalendarItem } from '~/features/calendar/composables/calendarDays';
import type { CalendarDrag } from '~/features/calendar/composables/useCalendarDrag';
import type { useCalendar } from '~/features/calendar/composables/useCalendar';
import { openDueItems } from '~/composables/useDueItems';
import AgendaNote from '~/features/calendar/components/AgendaNote.vue';
import AgendaPlan from '~/features/calendar/components/AgendaPlan.vue';

type Calendar = ReturnType<typeof useCalendar>;

const props = defineProps<{ calendar: Calendar; drag: CalendarDrag }>();
const emit = defineEmits<{ (e: 'open', item: CalendarItem): void; (e: 'add'): void }>();

const TABS = [
  { id: 'day', label: 'Dia' },
  { id: 'week', label: '7 dias' },
  { id: 'plan', label: 'Plano' },
] as const;

const isTask = (item: CalendarItem) => item.kind === 'task' || item.kind === 'habit';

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
.agenda {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5cqw;
  color: #f3dcaa;
  font-family: var(--font-guild-title, 'Cinzel', serif);
}

.tabs {
  flex: 0 0 auto;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.3cqw;
}

/* abas carimbadas no couro */
.tab,
.add {
  padding: 0.35cqw 0;
  border: 1px solid rgba(243, 220, 170, 0.35);
  border-radius: 0.25cqw;
  background: rgba(40, 18, 6, 0.45);
  color: #f3dcaa;
  font: inherit;
  font-size: max(10px, 0.8cqw);
  font-weight: 700;
  letter-spacing: 0.05em;
  cursor: pointer;
  transition: background 0.15s ease;
}

.tab:hover,
.add:hover {
  background: rgba(40, 18, 6, 0.65);
}

.adds {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.4cqw;
  margin: 0.5cqw 0;
}

.add {
  min-width: 0;
}

.tab.is-active {
  background: rgba(243, 220, 170, 0.92);
  color: #3a2410;
  box-shadow: inset 0 0 0 1px rgba(80, 40, 10, 0.4);
}

.tab:focus-visible,
.add:focus-visible {
  outline: 2px solid #f3dcaa;
  outline-offset: 2px;
}

.list {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding-right: 0.2cqw;
  scrollbar-width: thin;
  scrollbar-color: rgba(243, 220, 170, 0.5) transparent;
}

.heading {
  margin: 0 0 0.4cqw;
  font-size: max(10px, 0.85cqw);
  font-weight: 700;
  letter-spacing: 0.03em;
  color: #f3dcaa;
  text-shadow: 0 1px 0 rgba(30, 12, 2, 0.8);
}

.group {
  margin-bottom: 0.7cqw;
}

.notes {
  margin: 0 0 0.6cqw;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.5cqw;
}

.empty {
  margin: 0.5cqw 0 0;
  font-size: max(10px, 0.78cqw);
  font-style: italic;
  line-height: 1.35;
  color: rgba(243, 220, 170, 0.8);
}
</style>
