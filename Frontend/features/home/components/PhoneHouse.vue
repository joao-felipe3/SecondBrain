<!-- A Casa no celular com as folhas da refeição por cima. As páginas de dentro continuam em `HeroHouseView.vue`. -->
<template>
  <div>
    <PhoneHouseHome
      :plan="plan"
      :recipes="recipes"
      :profile="profile"
      :today="today"
      :minute="minuteOf(now)"
      :logged="logs.length"
      :room-paused="roomPaused"
      :room-reminder="roomReminder"
      :loading="loading || busy"
      :busy="busy"
      @open="$emit('open', $event)"
      @pick="pick"
      @ate="(slot) => ate(slot, 1)"
      @plan-b="(slot) => swap(slot)"
      @change="(id) => (sheet = { id, view: 'pick' })"
      @other="(id) => (sheet = { id, view: 'other' })"
      @retry="loadAll()"
    />
    <button
      v-if="!sheet && (notice || error)"
      type="button"
      class="training-note"
      :class="{ 'is-error': !notice }"
      :role="notice ? 'status' : 'alert'"
      @click="clear"
    >
      {{ notice ?? error }} <span aria-label="Fechar aviso">✕</span>
    </button>

    <template v-if="sheet && opened">
      <PhoneMealSheet
        v-if="sheet.view === 'meal'"
        :slot-data="opened"
        :recipes="recipes"
        :log="logs.find((log) => log.slotId === opened!.id) ?? null"
        :error="error"
        :busy="busy"
        @close="sheet = null"
        @ate="(portion) => ate(opened!, portion)"
        @portion="adjust(opened, $event)"
        @plan-b="swap(opened)"
        @other="sheet.view = 'other'"
        @change="sheet.view = 'pick'"
        @undo="undo(opened)"
        @status="(status) => save(opened!, { status })"
      />
      <PhoneMealPicker
        v-else-if="sheet.view === 'pick'"
        :slot-data="opened"
        :recipes="recipes"
        :profile="profile"
        :error="error"
        :busy="busy"
        @close="sheet = null"
        @pick="(meal) => save(opened!, { ...meal, activeChoice: 'primary', status: 'planned' })"
      />
      <PhoneMealOther
        v-else
        :label="opened.label"
        :error="error"
        :busy="busy"
        @close="sheet = null"
        @save="(title) => ate(opened!, 1, title)"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { useKitchen } from '../composables/useKitchen';
import type { useNutritionIntake } from '../composables/useNutritionIntake';
import { todayDateKeyLocal, todayMondayKey, type MealPlanSlot } from '../kitchen.types';
import { daySlots, minuteOf, plateTone } from '../phoneKitchen';
import PhoneHouseHome, { type HouseTool } from './PhoneHouseHome.vue';
import PhoneMealOther from './PhoneMealOther.vue';
import PhoneMealPicker from './PhoneMealPicker.vue';
import PhoneMealSheet from './PhoneMealSheet.vue';

const props = defineProps<{
  kitchen: ReturnType<typeof useKitchen>;
  intake: ReturnType<typeof useNutritionIntake>;
  roomPaused: boolean;
  roomReminder: boolean;
}>();
defineEmits<{ open: [tool: HouseTool] }>();

const { profile, recipes, weekPlan, loading, loadAll, loadWeek, updateSlot, togglePlanB } =
  props.kitchen;
const { dayLogs, selectedDate, loadDayData, logFromPlannedSlot, adjustLogPortion, deleteMealLog } =
  props.intake;

const busy = computed(() => props.kitchen.busy.value || props.intake.busy.value);
const notice = computed(() => props.intake.notice.value ?? props.kitchen.notice.value);
const error = computed(() => props.intake.error.value ?? props.kitchen.error.value);
function clear() {
  for (const source of [props.intake, props.kitchen]) {
    source.notice.value = null;
    source.error.value = null;
  }
}

// ---------- o relógio: a refeição da vez e a virada do dia
const now = ref(new Date());
const today = ref(todayDateKeyLocal());
function tick() {
  now.value = new Date();
  today.value = todayDateKeyLocal();
}
let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  timer = setInterval(tick, 30_000);
  document.addEventListener('visibilitychange', tick);
});
onBeforeUnmount(() => {
  clearInterval(timer);
  document.removeEventListener('visibilitychange', tick);
});

/** A Casa é sempre hoje: o Cardápio e O que comi podem ter ficado em outra data. */
function syncToday() {
  const monday = todayMondayKey();
  if (weekPlan.value && weekPlan.value.weekStart !== monday) void loadWeek(monday);
  void loadDayData(today.value);
}
watch(today, syncToday);
onMounted(syncToday);

/** só a semana de hoje: enquanto ela volta, a outra não aparece */
const plan = computed(() => (weekPlan.value?.weekStart === todayMondayKey() ? weekPlan.value : null));
const logs = computed(() => (selectedDate.value === today.value ? dayLogs.value : []));

// ---------- a folha aberta
const sheet = ref<{ id: string; view: 'meal' | 'pick' | 'other' } | null>(null);
const opened = computed(
  () => daySlots(weekPlan.value, today.value).find((slot) => slot.id === sheet.value?.id) ?? null,
);
watch(sheet, (value) => value && clear());

function pick(id: string) {
  const slot = daySlots(weekPlan.value, today.value).find((item) => item.id === id);
  if (slot) sheet.value = { id, view: plateTone(slot) === 'empty' ? 'pick' : 'meal' };
}

async function ate(slot: MealPlanSlot, portion: number, title?: string) {
  clear();
  if (await logFromPlannedSlot(slot.id, weekPlan.value!.weekStart, portion, title)) sheet.value = null;
}
async function swap(slot: MealPlanSlot) {
  clear();
  await togglePlanB(slot.id);
}
async function save(slot: MealPlanSlot, body: Record<string, unknown>) {
  clear();
  if (await updateSlot(slot.id, body)) sheet.value = null;
}
async function adjust(slot: MealPlanSlot, portion: number) {
  clear();
  const log = logs.value.find((item) => item.slotId === slot.id);
  if (log) await adjustLogPortion(log.id, portion);
}
async function undo(slot: MealPlanSlot) {
  clear();
  const log = logs.value.find((item) => item.slotId === slot.id);
  if (log && !(await deleteMealLog(log.id))) return;
  await save(slot, { status: 'planned' });
}
</script>
