<!-- Os lembretes da cozinha: os que o app cria para a véspera e os que a pessoa escreve, com o dia e a hora dela. -->
<template>
  <PhoneAcademyBottom title="Lembretes da véspera" @close="$emit('close')">
    <p v-if="error && !busy" class="lf-notice is-error" role="alert">{{ error }}</p>
    <ul v-if="rows.length" class="mk-rows">
      <li v-for="row in rows" :key="row.id">
        <div class="mk-line" :class="{ 'is-done': !row.open }">
          <span>
            <strong>{{ row.title }}</strong>
            <small class="is-long">{{ row.when }}{{ row.detail && ` · ${row.detail}` }}</small>
          </span>
        </div>
        <template v-if="row.open">
          <button type="button" class="lf-plain" :disabled="busy" @click="set(row.id, 'done')">
            Feito
          </button>
          <button
            type="button"
            class="tp-trash"
            :aria-label="`Dispensar ${row.title}`"
            :disabled="busy"
            @click="set(row.id, 'dismissed')"
          >
            ✕
          </button>
        </template>
        <button v-else type="button" class="reopen" :disabled="busy" @click="set(row.id, 'pending')">
          Reabrir
        </button>
      </li>
    </ul>
    <p v-else class="lf-text">
      Nenhum pela frente. Os de descongelar, comprar e separar marmita aparecem sozinhos.
    </p>

    <form class="new-reminder" @submit.prevent="save">
      <h3 class="lf-heading">Novo lembrete</h3>
      <input
        v-model="title"
        class="lf-input"
        maxlength="120"
        autocomplete="off"
        aria-label="O que lembrar"
        placeholder="Ex.: descongelar a tilápia"
      />
      <div class="lf-row">
        <PhoneTrainingSelect v-model="date" :options="days" label="Dia" class="pick" />
        <PhoneTrainingSelect v-model="hour" :options="hours" label="Hora" class="pick is-hour" />
        <button type="submit" class="lf-go" :disabled="busy || !title.trim()">Lembrar</button>
      </div>
    </form>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import { todayDateKeyLocal } from '~/features/home/kitchen.types';
import { minuteOf } from '~/features/home/phoneKitchen';
import PhoneTrainingSelect from '~/features/training/components/PhoneTrainingSelect.vue';
import '~/features/training/components/PhoneTrainingPages.css';
import type { useMarketMarks } from '../composables/useMarketMarks';
import type { useMarketPrep } from '../composables/useMarketPrep';
import type { KitchenReminderStatus } from '../market.types';
import { reminderDays, reminderHours, type ReminderRow } from '../phoneMarket';
import './PhoneMarket.css';

const props = defineProps<{
  rows: ReminderRow[];
  market: ReturnType<typeof useMarketPrep>;
  marks: ReturnType<typeof useMarketMarks>;
}>();
defineEmits<{ close: [] }>();
const { busy, error, updateReminder, addReminder } = props.market;
error.value = null;

const set = (id: string, status: KitchenReminderStatus) =>
  props.marks.enqueue(() => updateReminder(id, status));

const EVENING = String(20 * 60);
const today = todayDateKeyLocal();
const minute = minuteOf(new Date());
const days = reminderDays(today, minute);
const title = ref('');
const date = ref(days[0]!.id);
const hours = computed(() => reminderHours(date.value, today, minute));
const hour = ref(EVENING);
watch(
  hours,
  (list) => {
    if (!list.some((item) => item.id === hour.value)) hour.value = list[0]!.id;
  },
  { immediate: true },
);

async function save() {
  const payload = {
    title: title.value.trim(),
    remindDate: date.value,
    remindMinute: Number(hour.value),
  };
  if (await props.marks.enqueue(() => addReminder(payload))) title.value = '';
}
</script>

<style scoped>
.mk-rows li {
  gap: 6px;
  min-height: 52px;
}

.mk-rows .lf-plain {
  min-height: 44px;
  margin-bottom: 2px;
  font-size: 0.8rem;
}

.reopen {
  min-width: 64px;
  min-height: 44px;
  color: #7a2416;
  font: 600 0.82rem var(--font-guild-body);
}

.new-reminder {
  display: grid;
  gap: 9px;
  margin-top: 4px;
}

.pick {
  flex: 1.15;
}

.pick.is-hour {
  flex: 0.7;
}
</style>
