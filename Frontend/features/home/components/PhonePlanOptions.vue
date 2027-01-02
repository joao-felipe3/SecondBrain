<!-- O que se faz de vez em quando com a semana: reler a rotina e guardar, usar ou excluir um cardápio. -->
<template>
  <PhoneAcademyBottom title="Opções da semana" @close="$emit('close')">
    <p v-if="error && !busy" class="lf-notice is-error" role="alert">{{ error }}</p>
    <button type="button" class="hp-line" :disabled="busy" @click="run(syncWithRoutine)">
      <PhoneHouseMedal name="labels" />
      <span>
        <strong>Ajustar pela minha rotina</strong>
        <small>Relê os horários e os lugares. Os pratos ficam.</small>
      </span>
      <i aria-hidden="true">›</i>
    </button>

    <h3 class="lf-heading">
      Cardápios salvos <small>{{ templates.length || '' }}</small>
    </h3>
    <ul v-if="templates.length" class="saved">
      <li v-for="item in templates" :key="item.id">
        <span>
          <strong>{{ item.templateName }}</strong>
          <small class="lf-small">
            {{ plural(item.plannedMealsCount, 'prato', 'pratos') }} ·
            {{ plural(item.planBCount, 'Plano B', 'Planos B') }}
          </small>
        </span>
        <button type="button" class="lf-plain" :disabled="busy" @click="use(item)">Usar</button>
        <button
          type="button"
          class="tp-trash"
          :aria-label="`Excluir ${item.templateName}`"
          :disabled="busy"
          @click="drop(item)"
        >
          <Trash2 :size="18" aria-hidden="true" />
        </button>
      </li>
    </ul>
    <p v-else class="lf-text">Uma semana que deu certo pode ser guardada e usada de novo.</p>

    <form class="lf-field" @submit.prevent="keep">
      <label for="plan-name">Guardar esta semana como</label>
      <div class="lf-row">
        <input
          id="plan-name"
          v-model="name"
          class="lf-input"
          maxlength="100"
          autocomplete="off"
          placeholder="Nome do cardápio"
        />
        <button type="submit" class="lf-go keep" :disabled="busy || !name.trim()">Guardar</button>
      </div>
    </form>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { Trash2 } from 'lucide-vue-next';
import { askConfirm } from '~/composables/ui/useConfirm';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import { plural } from '~/features/training/phoneTrainingPages';
import type { useKitchen } from '../composables/useKitchen';
import type { MealPlanTemplateSummary } from '../kitchen.types';
import { mealOf } from '../phoneKitchen';
import PhoneHouseMedal from './PhoneHouseMedal.vue';
import './PhoneHousePages.css';

const props = defineProps<{ kitchen: ReturnType<typeof useKitchen> }>();
const emit = defineEmits<{ close: [] }>();
const {
  templates,
  weekPlan,
  busy,
  error,
  syncWithRoutine,
  applyTemplate,
  saveCurrentAsTemplate,
  deleteTemplate,
} = props.kitchen;
error.value = null;

/** deu certo: a folha fecha e a semana aparece mudada */
async function run(action: () => Promise<unknown>) {
  if (await action()) emit('close');
}

async function use(item: MealPlanTemplateSummary) {
  const chosen = weekPlan.value?.slots.some((slot) => mealOf(slot));
  const sure =
    !chosen ||
    (await askConfirm({
      title: `Usar "${item.templateName}"?`,
      message: 'Os pratos já escolhidos nesta semana dão lugar aos do cardápio salvo.',
      confirmText: 'Usar',
    }));
  if (sure) await run(() => applyTemplate(item.id));
}

async function drop(item: MealPlanTemplateSummary) {
  const sure = await askConfirm({
    title: 'Excluir este cardápio salvo?',
    message: `"${item.templateName}" sai da lista. As semanas que já usaram ele não mudam.`,
    confirmText: 'Excluir',
    danger: true,
  });
  if (sure) await deleteTemplate(item.id);
}

const name = ref('');
const keep = () => run(() => saveCurrentAsTemplate(name.value.trim()));
</script>

<style scoped>
.saved {
  margin-top: -6px;
}

.saved li {
  display: flex;
  gap: 8px;
  align-items: center;
  min-height: 56px;
  border-bottom: 1px solid #d3b27a88;
}

.saved li > span {
  flex: 1;
  min-width: 0;
}

.saved strong {
  font-size: 0.87rem;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.keep {
  flex: none;
}
</style>
