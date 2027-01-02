<!-- A Casa no celular com as folhas da refeição por cima. As páginas de dentro abrem em `HeroHouseView.vue`. -->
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
      @pick="(id) => (sheet = { id })"
      @ate="ate"
      @plan-b="swap"
      @change="(id) => (sheet = { id, view: 'pick' })"
      @other="(id) => (sheet = { id, view: 'other' })"
      @retry="loadAll()"
    />
    <PhoneHouseNote v-if="!sheet" :sources="[intake, kitchen]" />
    <PhoneMealFlow
      v-if="sheet"
      :key="sheet.id"
      :kitchen="kitchen"
      :intake="intake"
      :slot-id="sheet.id"
      :start="sheet.view"
      :today="today"
      @close="sheet = null"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { useKitchen } from '../composables/useKitchen';
import type { useNutritionIntake } from '../composables/useNutritionIntake';
import { todayDateKeyLocal, todayMondayKey, type MealPlanSlot } from '../kitchen.types';
import { minuteOf } from '../phoneKitchen';
import PhoneHouseHome, { type HouseTool } from './PhoneHouseHome.vue';
import PhoneHouseNote from './PhoneHouseNote.vue';
import PhoneMealFlow, { type MealView } from './PhoneMealFlow.vue';

const props = defineProps<{
  kitchen: ReturnType<typeof useKitchen>;
  intake: ReturnType<typeof useNutritionIntake>;
  roomPaused: boolean;
  roomReminder: boolean;
}>();
defineEmits<{ open: [tool: HouseTool] }>();

const { profile, recipes, weekPlan, loading, loadAll, loadWeek, togglePlanB } = props.kitchen;
const { dayLogs, selectedDate, loadDayData, logFromPlannedSlot } = props.intake;

const busy = computed(() => props.kitchen.busy.value || props.intake.busy.value);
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
const sheet = ref<{ id: string; view?: MealView } | null>(null);

async function ate(slot: MealPlanSlot) {
  clear();
  await logFromPlannedSlot(slot.id, weekPlan.value!.weekStart, 1);
}
async function swap(slot: MealPlanSlot) {
  clear();
  await togglePlanB(slot.id);
}
</script>
