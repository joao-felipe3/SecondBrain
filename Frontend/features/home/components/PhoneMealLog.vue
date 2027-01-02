<!-- Um registro feito por fora do cardápio: os alimentos dele, a porção e excluir. -->
<template>
  <PhoneAcademyBottom :title="log.title" @close="$emit('close')">
    <p v-if="error && !busy" class="lf-notice is-error" role="alert">{{ error }}</p>
    <div v-if="log.items.length" class="hp-facts">
      <p v-for="(item, i) in log.items" :key="i">
        <span>{{ item.name }}</span>
        <strong>
          {{ item.unitLabel || `${item.grams} g`
          }}<template v-if="!numberless"> · {{ numberText(item.macros.kcal) }} kcal</template>
        </strong>
      </p>
    </div>
    <p v-if="!numberless" class="lf-small">
      Ao todo, {{ numberText(log.totals.proteinG) }} g de proteína, {{ numberText(log.totals.carbsG) }} g
      de carboidrato e {{ numberText(log.totals.fatG) }} g de gordura.
    </p>
    <p class="lf-small">Quanto comi</p>
    <PhoneAcademySeg
      :model-value="String(log.portionMultiplier)"
      :options="PORTIONS"
      label="Quanto comi"
      :disabled="busy"
      @update:model-value="adjustLogPortion(log.id, Number($event))"
    />
    <button type="button" class="lf-plain is-danger" :disabled="busy" @click="remove">
      Excluir registro
    </button>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { askConfirm } from '~/composables/ui/useConfirm';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import PhoneAcademySeg from '~/features/academy/components/PhoneAcademySeg.vue';
import type { useNutritionIntake } from '../composables/useNutritionIntake';
import type { MealLogItem } from '../kitchen.types';
import { numberText } from '../phoneHousePages';
import './PhoneHousePages.css';

const props = defineProps<{
  log: MealLogItem;
  intake: ReturnType<typeof useNutritionIntake>;
  numberless: boolean;
}>();
const emit = defineEmits<{ close: [] }>();
const { busy, error, adjustLogPortion, deleteMealLog } = props.intake;
error.value = null;

const PORTIONS = [
  { id: '0.5', label: 'Metade' },
  { id: '1', label: 'Uma' },
  { id: '1.5', label: 'Uma e meia' },
  { id: '2', label: 'Duas' },
];

async function remove() {
  const sure = await askConfirm({
    title: 'Excluir este registro?',
    message: `"${props.log.title}" sai do dia.`,
    confirmText: 'Excluir',
    danger: true,
  });
  if (sure && (await deleteMealLog(props.log.id))) emit('close');
}
</script>
