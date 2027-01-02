<!-- O que cabe no dia: cruza as ideias guardadas com o tempo livre, o dinheiro e a energia. -->
<template>
  <PhoneRoomSheet
    :vault="vault"
    title="O que cabe no dia?"
    :save="answer ? 'Ver de novo' : 'Ver o que cabe'"
    :ready="money !== undefined"
    @close="$emit('close')"
    @save="ask"
  >
    <div class="rp-two">
      <label class="lf-field">
        Dia
        <input v-model="form.date" type="date" class="lf-input" />
      </label>
      <label class="lf-field">
        Gastar até
        <input
          v-model="form.money"
          type="text"
          inputmode="decimal"
          class="lf-input"
          placeholder="R$"
          maxlength="12"
        />
      </label>
    </div>
    <p v-if="money === undefined" class="lf-small is-wrong">Escreva o valor assim: 120 ou 120,50.</p>
    <PhoneRoomChips
      :model-value="form.weather"
      :options="[
        { id: 'any', label: 'Tanto faz' },
        { id: 'outdoor', label: 'Faz sol' },
        { id: 'indoor', label: 'Chove' },
      ]"
      label="Como está o tempo"
      @pick="form.weather = $event"
    />
    <label class="lf-switch is-boxed">
      <span>Só o que nunca fizemos</span><input v-model="form.fresh" type="checkbox" />
    </label>
    <template v-if="answer">
      <p class="lf-small" role="status">
        Sua energia: {{ answer.context.energyScore }} de 100<template
          v-if="answer.context.availableMinutes !== null"
        >
          · tempo livre seguido: {{ spanText(answer.context.availableMinutes) }}</template
        >
      </p>
      <ul v-if="answer.suggestions.length" class="rp-list">
        <PhoneRoomRow
          v-for="item in answer.suggestions"
          :key="item.idea.id"
          icon="star"
          :title="item.idea.title"
          :line="
            [
              `${spanText(item.totalMinutesWithTravel)} com o caminho`,
              ...shortReasons([...item.reasons, item.reservationReminder ?? '']),
            ]
              .filter(Boolean)
              .join(' · ')
          "
          @open="$emit('book', { idea: item.idea, date: form.date || undefined })"
        >
          <button
            type="button"
            class="lf-plain"
            @click="$emit('book', { idea: item.idea, date: form.date || undefined })"
          >
            Marcar
          </button>
        </PhoneRoomRow>
      </ul>
      <p v-else class="lf-text">
        Nenhuma ideia guardada cabe assim. Mude o valor ou guarde uma mais leve.
      </p>
    </template>
  </PhoneRoomSheet>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { todayKey } from '~/composables/utils/dayKeys';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import type { DateSuggestionsResponse, DateWeatherFit } from '../dates-time.types';
import { moneyOf, shortReasons, spanText } from '../phoneRoomPlaces';
import type { RelationshipPersonItem } from '../relationships.types';
import type { BlockStart } from './PhoneRoomBlockSheet.vue';
import PhoneRoomChips from './PhoneRoomChips.vue';
import PhoneRoomRow from './PhoneRoomRow.vue';
import PhoneRoomSheet from './PhoneRoomSheet.vue';

const props = defineProps<{
  vault: ReturnType<typeof useRelationshipsVault>;
  person: RelationshipPersonItem;
}>();
defineEmits<{ close: []; book: [start: BlockStart] }>();

const form = reactive({
  date: todayKey(),
  money: '',
  weather: 'any' as DateWeatherFit,
  fresh: false,
});
const money = computed(() => moneyOf(form.money));
const answer = ref<DateSuggestionsResponse | null>(null);
async function ask() {
  answer.value = await props.vault.fetchDateSuggestions({
    personId: props.person.id,
    date: form.date || undefined,
    maxBudgetBrl: money.value ?? null,
    weather: form.weather,
    onlyNewTogether: form.fresh,
  });
}
</script>
