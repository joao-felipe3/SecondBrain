<!--
  As folhas de uma refeição do cardápio, de qualquer dia: a própria refeição, escolher o prato, "comi outra coisa" e os
  ajustes. A Casa, o Cardápio, O que comi e a Revisão abrem por aqui.
-->
<template>
  <PhoneMealSheet
    v-if="opened && view === 'meal'"
    :slot-data="opened"
    :today="today"
    :recipes="recipes"
    :log="log"
    :error="error"
    :busy="busy"
    @close="$emit('close')"
    @ate="(portion) => ate(portion)"
    @portion="adjust"
    @plan-b="act(() => togglePlanB(opened!.id))"
    @other="view = 'other'"
    @change="view = 'pick'"
    @undo="undo"
    @blank="save({ recipeId: null, mealTitle: '', activeChoice: 'primary', status: 'planned' })"
    @settings="view = 'settings'"
    @status="(status) => save({ status })"
  />
  <PhoneMealPicker
    v-else-if="opened && view === 'pick'"
    :slot-data="opened"
    :today="today"
    :recipes="recipes"
    :profile="profile"
    :error="error"
    :busy="busy"
    @close="$emit('close')"
    @pick="(meal) => save({ ...meal, activeChoice: 'primary', status: 'planned' })"
    @settings="view = 'settings'"
  />
  <PhoneMealSettings
    v-else-if="opened && view === 'settings'"
    :slot-data="opened"
    :recipes="recipes"
    :error="error"
    :busy="busy"
    @close="$emit('close')"
    @save="save"
  />
  <PhoneMealOther
    v-else-if="opened"
    :label="opened.label"
    :error="error"
    :busy="busy"
    @close="$emit('close')"
    @save="(title) => ate(1, title)"
  />
</template>

<script lang="ts">
export type MealView = 'meal' | 'pick' | 'other' | 'settings';
</script>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type { useKitchen } from '../composables/useKitchen';
import type { useNutritionIntake } from '../composables/useNutritionIntake';
import { plateTone } from '../phoneKitchen';
import PhoneMealOther from './PhoneMealOther.vue';
import PhoneMealPicker from './PhoneMealPicker.vue';
import PhoneMealSettings from './PhoneMealSettings.vue';
import PhoneMealSheet from './PhoneMealSheet.vue';

const props = defineProps<{
  kitchen: ReturnType<typeof useKitchen>;
  intake: ReturnType<typeof useNutritionIntake>;
  slotId: string;
  /** sem ela, o prato vazio abre na escolha e os outros na própria refeição */
  start?: MealView;
  today: string;
}>();
const emit = defineEmits<{ close: [] }>();

const { profile, recipes, weekPlan, updateSlot, togglePlanB } = props.kitchen;
const { dayLogs, selectedDate, loadDayData, logFromPlannedSlot, adjustLogPortion, deleteMealLog } =
  props.intake;
const busy = computed(() => props.kitchen.busy.value || props.intake.busy.value);
const error = computed(() => props.intake.error.value ?? props.kitchen.error.value);

const opened = computed(() => weekPlan.value?.slots.find((slot) => slot.id === props.slotId) ?? null);
const view = ref<MealView>(
  props.start ?? (opened.value && plateTone(opened.value) === 'empty' ? 'pick' : 'meal'),
);
const log = computed(() =>
  selectedDate.value === opened.value?.date
    ? (dayLogs.value.find((item) => item.slotId === props.slotId) ?? null)
    : null,
);

function clear() {
  for (const source of [props.intake, props.kitchen]) {
    source.notice.value = null;
    source.error.value = null;
  }
}
onMounted(() => {
  clear();
  // o registro de outro dia ainda não foi buscado
  const date = opened.value?.date;
  if (date && date <= props.today && selectedDate.value !== date) void loadDayData(date);
});

async function act(change: () => Promise<unknown>): Promise<unknown> {
  clear();
  return change();
}
async function ate(portion: number, title?: string) {
  const week = weekPlan.value!.weekStart;
  if (await act(() => logFromPlannedSlot(props.slotId, week, portion, title))) emit('close');
}
async function save(body: Record<string, unknown>) {
  if (await act(() => updateSlot(props.slotId, body))) emit('close');
}
async function adjust(portion: number) {
  const id = log.value?.id;
  if (id) await act(() => adjustLogPortion(id, portion));
}
async function undo() {
  const id = log.value?.id;
  if (id && !(await act(() => deleteMealLog(id)))) return;
  await save({ status: 'planned' });
}
</script>
