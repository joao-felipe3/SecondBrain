<!-- Um item da despensa: novo, com nome e setor, ou já guardado, com a situação dele em cima. -->
<template>
  <PhoneAcademyBottom :title="item?.name ?? 'Novo na despensa'" close-text="" @close="$emit('close')">
    <p v-if="error && !busy" class="lf-notice is-error" role="alert">{{ error }}</p>
    <form class="pantry-form" @submit.prevent="save">
      <template v-if="item">
        <p class="tp-label">Como está</p>
        <PhoneAcademySeg v-model="draft.status" :options="STATUSES" label="Como está" />
        <PhoneWorkoutStepper
          v-model="draft.amount"
          class="how-much"
          label="Quantidade"
          :unit="item.unit"
          :max="100000"
          :step="quantityStep(item.quantity, item.unit)"
        />
      </template>
      <template v-else>
        <label class="lf-field">
          O que é
          <input
            v-model="draft.name"
            class="lf-input"
            maxlength="100"
            autocomplete="off"
            placeholder="Ex.: arroz"
          />
        </label>
        <PhoneAmountFields v-model:quantity="draft.quantity" v-model:unit="draft.unit" />
      </template>
      <label class="lf-field">
        Vence em (se souber)
        <input v-model="draft.expiresOn" class="lf-input" type="date" />
      </label>
      <p class="tp-label">Onde está guardado</p>
      <PhoneAcademySeg v-model="draft.place" :options="PANTRY_PLACES" label="Onde está guardado" />
      <PhoneAislePick v-if="!item" v-model="draft.aisle" />
      <div class="lf-row">
        <button type="button" class="lf-plain" @click="$emit('close')">Cancelar</button>
        <button type="submit" class="lf-go" :disabled="busy || !ready">Guardar</button>
      </div>
      <button v-if="item" type="button" class="drop" :disabled="busy" @click="drop">
        Tirar da despensa
      </button>
    </form>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { computed, reactive } from 'vue';
import { askConfirm } from '~/composables/ui/useConfirm';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import PhoneAcademySeg from '~/features/academy/components/PhoneAcademySeg.vue';
import type { GroceryAisle } from '~/features/home/kitchen.types';
import { parseNumber } from '~/features/home/phoneHousePages';
import PhoneWorkoutStepper from '~/features/training/components/PhoneWorkoutStepper.vue';
import '~/features/training/components/PhoneTrainingPages.css';
import type { useMarketPrep } from '../composables/useMarketPrep';
import type { PantryItem } from '../market.types';
import { PANTRY_PLACES, quantityStep } from '../phoneMarket';
import PhoneAislePick from './PhoneAislePick.vue';
import PhoneAmountFields from './PhoneAmountFields.vue';

const props = defineProps<{ item?: PantryItem; market: ReturnType<typeof useMarketPrep> }>();
const emit = defineEmits<{ close: [] }>();
const { busy, error, addPantryItem, updatePantryItem, deletePantryItem } = props.market;
error.value = null;

const STATUSES = [
  { id: 'in_stock', label: 'Tem' },
  { id: 'low', label: 'Acabando' },
  { id: 'out', label: 'Acabou' },
] as const;

const draft = reactive({
  name: '',
  quantity: '1',
  unit: 'un',
  aisle: 'pantry' as GroceryAisle,
  status: props.item?.status ?? 'in_stock',
  amount: props.item?.quantity ?? 1,
  expiresOn: props.item?.expiresOn ?? '',
  place: props.item?.storageLocation ?? 'pantry',
});
const ready = computed(
  () => !!props.item || (!!draft.name.trim() && parseNumber(draft.quantity) !== null),
);

async function save() {
  const shared = { storageLocation: draft.place, expiresOn: draft.expiresOn || null };
  const saved = props.item
    ? await updatePantryItem(props.item.id, {
        ...shared,
        status: draft.status,
        quantity: draft.amount,
      })
    : await addPantryItem({
        ...shared,
        name: draft.name.trim(),
        quantity: parseNumber(draft.quantity),
        unit: draft.unit.trim() || 'un',
        aisle: draft.aisle,
      });
  if (saved) emit('close');
}

async function drop() {
  const sure = await askConfirm({
    title: 'Tirar da despensa?',
    message: `"${props.item!.name}" sai do estoque. Se só acabou, marque "Acabou".`,
    confirmText: 'Tirar',
    danger: true,
  });
  if (sure && (await deletePantryItem(props.item!.id))) emit('close');
}
</script>

<style scoped>
.pantry-form {
  display: grid;
  gap: 10px;
}

.how-much {
  --stepper: 62px;
}

.drop {
  min-height: 44px;
  color: #9a2413;
  font: 600 0.86rem var(--font-guild-body);
  text-align: center;
}
</style>
