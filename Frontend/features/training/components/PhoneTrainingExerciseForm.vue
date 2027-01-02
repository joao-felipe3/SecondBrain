<!-- Cadastrar ou editar um exercício do catálogo. -->
<template>
  <PhoneAcademyBottom
    :title="exercise ? 'Editar exercício' : 'Novo exercício'"
    close-text=""
    @close="$emit('close')"
  >
    <form class="form" @submit.prevent="submit">
      <label class="lf-field">
        Nome
        <input
          v-model="name"
          class="lf-input"
          maxlength="120"
          autocomplete="off"
          placeholder="Ex.: Remada curvada"
        />
      </label>
      <PhoneTrainingSelect v-model="muscle" :options="MUSCLES" label="Músculo principal" />
      <label class="lf-field">
        Usa
        <input v-model="equipment" class="lf-input" autocomplete="off" placeholder="Ex.: barra, banco" />
      </label>
      <label class="lf-field">
        No lugar dele
        <input
          v-model="substitutes"
          class="lf-input"
          autocomplete="off"
          placeholder="Ex.: Remada baixa, Barra fixa"
        />
      </label>
      <label class="lf-field">
        Como fazer
        <textarea
          v-model="notes"
          class="lf-input"
          maxlength="500"
          placeholder="Um cuidado para lembrar"
        />
      </label>
      <p v-if="failed && !busy && error" class="lf-notice is-error" role="alert">{{ error }}</p>
      <div class="lf-row">
        <button type="button" class="lf-plain" @click="$emit('close')">Cancelar</button>
        <button type="submit" class="lf-go" :disabled="busy || !name.trim()">
          {{ busy ? 'Guardando…' : 'Guardar' }}
        </button>
      </div>
    </form>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import { splitWords } from '../phoneTrainingPages';
import { MUSCLE_LABELS, type ExerciseItem, type MuscleGroup } from '../training.types';
import PhoneTrainingSelect from './PhoneTrainingSelect.vue';

const props = defineProps<{
  exercise?: ExerciseItem;
  busy: boolean;
  error: string | null;
  save: (payload: Record<string, unknown>) => Promise<unknown>;
}>();
const emit = defineEmits<{ close: [] }>();

const MUSCLES = Object.entries(MUSCLE_LABELS).map(([id, label]) => ({ id: id as MuscleGroup, label }));

const name = ref(props.exercise?.name ?? '');
const muscle = ref<MuscleGroup>(props.exercise?.muscleGroup ?? 'quads');
const equipment = ref(props.exercise?.equipment.join(', ') ?? '');
const substitutes = ref(props.exercise?.substitutes.join(', ') ?? '');
const notes = ref(props.exercise?.notes ?? '');

const failed = ref(false);
async function submit() {
  if (props.busy || !name.value.trim()) return;
  failed.value = false;
  const saved = await props.save({
    name: name.value.trim(),
    muscleGroup: muscle.value,
    equipment: splitWords(equipment.value),
    substitutes: splitWords(substitutes.value),
    notes: notes.value.trim(),
    isCardio: muscle.value === 'cardio',
  });
  if (saved) emit('close');
  else failed.value = true;
}
</script>

<style scoped>
.form {
  display: grid;
  gap: 10px;
  min-width: 0;
}

textarea.lf-input {
  min-height: 62px;
}
</style>
