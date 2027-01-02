<!-- Os ajustes de uma refeição: a hora, onde vai ser, o tempo, se dá para esquentar, o Plano B e uma nota. -->
<template>
  <PhoneAcademyBottom
    :title="`Ajustes: ${slotData.label.toLowerCase()}`"
    close-text=""
    @close="$emit('close')"
  >
    <form class="form" @submit.prevent="submit">
      <p v-if="slotData.routineHint" class="lf-small">Na sua rotina: {{ slotData.routineHint }}</p>
      <div class="tp-pair">
        <label class="lf-field">
          Hora
          <input v-model="hour" type="time" class="lf-input" required />
        </label>
        <PhoneTrainingSelect v-model="location" :options="PLACES" label="Onde" />
      </div>
      <PhoneWorkoutStepper
        v-model="minutes"
        class="minutes"
        label="Tempo para a refeição"
        unit="minutos para a refeição"
        :min="5"
        :max="180"
        :step="5"
      />
      <label class="lf-switch is-boxed">
        <span>Dá para esquentar</span>
        <input v-model="canReheat" type="checkbox" role="switch" />
      </label>
      <label v-if="hasMeal" class="lf-switch is-boxed">
        <span>Já está pronto, é só comer</span>
        <input v-model="ready" type="checkbox" role="switch" />
      </label>
      <label class="lf-field">
        Plano B, para quando o dia aperta
        <input
          v-model="planB"
          class="lf-input"
          maxlength="140"
          autocomplete="off"
          placeholder="Ex.: sanduíche natural"
        />
      </label>
      <div v-if="quick.length" class="tp-chips is-sliding" role="group" aria-label="Usar uma receita">
        <button
          v-for="recipe in quick"
          :key="recipe.id"
          type="button"
          :aria-pressed="planB === recipe.title"
          @click="planB = planB === recipe.title ? '' : recipe.title"
        >
          {{ recipe.title }}
        </button>
      </div>
      <label class="lf-field">
        Nota
        <input
          v-model="notes"
          class="lf-input"
          maxlength="300"
          autocomplete="off"
          placeholder="Ex.: descongelar na véspera"
        />
      </label>
      <p v-if="error && !busy" class="lf-notice is-error" role="alert">{{ error }}</p>
      <div class="lf-row">
        <button type="button" class="lf-plain" @click="$emit('close')">Cancelar</button>
        <button type="submit" class="lf-go" :disabled="busy || !hour">Guardar</button>
      </div>
    </form>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import PhoneTrainingSelect from '~/features/training/components/PhoneTrainingSelect.vue';
import PhoneWorkoutStepper from '~/features/training/components/PhoneWorkoutStepper.vue';
import '~/features/training/components/PhoneTrainingPages.css';
import {
  formatMinuteOfDay,
  type MealLocation,
  type MealPlanSlot,
  type NutritionRecipe,
} from '../kitchen.types';
import { mealOf } from '../phoneKitchen';

const props = defineProps<{
  slotData: MealPlanSlot;
  recipes: NutritionRecipe[];
  error: string | null;
  busy: boolean;
}>();
const emit = defineEmits<{ close: []; save: [body: Record<string, unknown>] }>();

const PLACES: Array<{ id: MealLocation; label: string }> = [
  { id: 'home', label: 'Em casa' },
  { id: 'work', label: 'No trabalho' },
  { id: 'street', label: 'Na rua' },
  { id: 'transit', label: 'No caminho' },
  { id: 'gym', label: 'Na academia' },
  { id: 'other', label: 'Outro lugar' },
];

const start = props.slotData;
const hour = ref(formatMinuteOfDay(start.plannedMinute));
const location = ref(start.location);
const minutes = ref(start.availableMinutes);
const canReheat = ref(start.canReheat);
const ready = ref(start.status === 'prepared');
const planB = ref(start.planBTitle);
const notes = ref(start.notes);

const hasMeal = mealOf(start) && (start.status === 'planned' || start.status === 'prepared');
/** as rápidas primeiro: as marcadas como Plano B; sem nenhuma, as de até 15 minutos */
const quick = computed(() => {
  const open = props.recipes.filter((recipe) => !recipe.archived);
  const marked = open.filter((recipe) => recipe.isPlanB);
  return marked.length ? marked : open.filter((recipe) => recipe.prepMinutes <= 15);
});

function submit() {
  const [h, m] = hour.value.split(':').map(Number);
  const title = planB.value.trim();
  const recipe = props.recipes.find((item) => item.title === title);
  emit('save', {
    plannedMinute: h! * 60 + m!,
    location: location.value,
    availableMinutes: minutes.value,
    canReheat: canReheat.value,
    planBTitle: title,
    planBRecipeId: recipe?.id ?? null,
    // sem Plano B escrito, a refeição volta ao prato do plano
    ...(title ? {} : { activeChoice: 'primary' }),
    ...(hasMeal ? { status: ready.value ? 'prepared' : 'planned' } : {}),
    notes: notes.value.trim(),
  });
}
</script>

<style scoped>
.form {
  display: grid;
  gap: 10px;
  min-width: 0;
}

.tp-pair {
  align-items: end;
}

.minutes {
  --stepper: 58px;
}

.is-sliding {
  margin: -3px -16px 0;
  padding: 0 16px;
}
</style>
