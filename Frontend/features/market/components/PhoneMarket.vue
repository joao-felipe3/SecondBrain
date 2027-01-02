<!-- O Mercado no celular: a barraca e, por cima, a página ou a folha aberta. -->
<template>
  <div>
    <PhoneMarketHome
      v-if="!page"
      :items="marks.items.value"
      :week="shoppingTitle(weekStart, monday)"
      :ready="!!shopping"
      :loading="loading"
      :busy="busy"
      :to-pantry="marks.toPantry.value"
      :pantry="pantryStatus(pantry?.items)"
      :cook="cookStatus(prepPlan, today)"
      :reminders="reminderStatus(reminders, today)"
      :menu="kitchen.weekPlan.value ? planStatus(kitchen.weekPlan.value) : 'da semana'"
      @list="openList"
      @open="open"
      @add="sheet = 'new'"
      @build="marks.enqueue(market.regenerateShopping)"
      @retry="market.loadAll()"
    />
    <component
      :is="PAGES[page]"
      v-else
      :market="market"
      :marks="marks"
      :kitchen="kitchen"
      :aisle="aisle"
      :reminders="reminders"
      @close="close"
    />
    <PhoneMarketNew v-if="sheet === 'new'" :market="market" :marks="marks" @close="sheet = ''" />
    <PhoneMarketReminders
      v-else-if="sheet === 'reminders' && prepPlan"
      :rows="reminders"
      :market="market"
      :marks="marks"
      @close="sheet = ''"
    />
    <PhoneHouseNote :sources="[market]" />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import PhoneHouseNote from '~/features/home/components/PhoneHouseNote.vue';
import { useKitchen } from '~/features/home/composables/useKitchen';
import { todayDateKeyLocal, todayMondayKey, type GroceryAisle } from '~/features/home/kitchen.types';
import { planStatus } from '~/features/home/phoneKitchen';
import '~/features/training/components/TrainingGround.css';
import { useMarketMarks } from '../composables/useMarketMarks';
import type { useMarketPrep } from '../composables/useMarketPrep';
import { cookStatus, pantryStatus, reminderRows, reminderStatus, shoppingTitle } from '../phoneMarket';
import PhoneMarketCook from './PhoneMarketCook.vue';
import PhoneMarketHome, { type MarketTool } from './PhoneMarketHome.vue';
import PhoneMarketList from './PhoneMarketList.vue';
import PhoneMarketNew from './PhoneMarketNew.vue';
import PhoneMarketPantry from './PhoneMarketPantry.vue';
import PhoneMarketReminders from './PhoneMarketReminders.vue';

const props = defineProps<{ market: ReturnType<typeof useMarketPrep> }>();
const { weekStart, shopping, pantry, prepPlan, loading, busy, notice, error } = props.market;
const marks = useMarketMarks(props.market);

const PAGES = { list: PhoneMarketList, pantry: PhoneMarketPantry, cook: PhoneMarketCook } as const;
const page = ref<keyof typeof PAGES | null>(null);
const sheet = ref<'' | 'new' | 'reminders'>('');
const aisle = ref<GroceryAisle>();

function clear() {
  notice.value = null;
  error.value = null;
}
function openList(at?: GroceryAisle) {
  clear();
  aisle.value = at;
  page.value = 'list';
}
function open(tool: MarketTool) {
  clear();
  if (tool === 'reminders') sheet.value = 'reminders';
  else page.value = tool;
}
function close() {
  clear();
  page.value = null;
}

// o cardápio e as receitas: a situação dele na barraca e "pôr no cardápio" na Despensa. Sem eles, o Mercado funciona igual
const kitchen = useKitchen();

// ---------- a virada do dia com o app aberto
const today = ref(todayDateKeyLocal());
const monday = computed(() => (today.value, todayMondayKey()));
function wake() {
  if (document.visibilityState === 'hidden' || today.value === todayDateKeyLocal()) return;
  const wasThisWeek = weekStart.value === monday.value;
  today.value = todayDateKeyLocal();
  void marks.enqueue(() => props.market.loadAll(wasThisWeek ? monday.value : undefined));
}
onMounted(() => {
  void kitchen.loadAll();
  document.addEventListener('visibilitychange', wake);
});
onBeforeUnmount(() => document.removeEventListener('visibilitychange', wake));

const reminders = computed(() =>
  reminderRows(prepPlan.value?.reminders, marks.missing.value, today.value),
);
</script>
