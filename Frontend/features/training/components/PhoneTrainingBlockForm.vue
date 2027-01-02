<!-- Um bloco novo no ciclo: o foco, quantas semanas e quantos treinos por semana. -->
<template>
  <PhoneAcademyBottom title="Próximo bloco" close-text="" @close="$emit('close')">
    <form class="form" @submit.prevent="submit">
      <p class="tp-label">Foco</p>
      <div class="tp-chips" role="group" aria-label="Foco">
        <button
          v-for="(label, id) in FOCUS_WORDS"
          :key="id"
          type="button"
          :aria-pressed="focus === id"
          @click="focus = id"
        >
          {{ label }}
        </button>
      </div>
      <input
        v-model="title"
        class="lf-input"
        maxlength="100"
        autocomplete="off"
        aria-label="Nome do bloco"
        :placeholder="`Nome: ${FOCUS_WORDS[focus]}`"
      />
      <div class="tp-pair">
        <PhoneWorkoutStepper
          v-model="weeks"
          label="Semanas"
          :unit="weeks === 1 ? 'semana' : 'semanas'"
          :min="1"
          :max="12"
        />
        <PhoneWorkoutStepper
          v-model="sessions"
          label="Treinos por semana"
          unit="por semana"
          :min="1"
          :max="10"
        />
      </div>
      <!-- com uma ou duas semanas não há o que aliviar: o servidor só encaixa a semana leve a partir de três -->
      <label v-if="weeks > 2 && focus !== 'deload'" class="lf-switch is-boxed">
        <span>Terminar com uma semana leve</span>
        <input v-model="deload" type="checkbox" role="switch" />
      </label>
      <p class="lf-small">{{ nextBlockText(macro, weeks) }}</p>
      <p v-if="failed && !busy && error" class="lf-notice is-error" role="alert">{{ error }}</p>
      <div class="lf-row">
        <button type="button" class="lf-plain" @click="$emit('close')">Cancelar</button>
        <button type="submit" class="lf-go" :disabled="busy">
          {{ busy ? 'Adicionando…' : 'Adicionar bloco' }}
        </button>
      </div>
    </form>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import { FOCUS_WORDS, nextBlockText } from '../phoneTrainingPages';
import type { MacrocycleItem, MesocycleFocus } from '../training.types';
import PhoneWorkoutStepper from './PhoneWorkoutStepper.vue';

const props = defineProps<{
  macro: MacrocycleItem;
  busy: boolean;
  error: string | null;
  save: (payload: Record<string, unknown>) => Promise<unknown>;
}>();
const emit = defineEmits<{ close: [] }>();

const title = ref('');
const focus = ref<MesocycleFocus>('strength');
const weeks = ref(4);
const sessions = ref(3);
const deload = ref(true);

const failed = ref(false);
async function submit() {
  if (props.busy) return;
  failed.value = false;
  const saved = await props.save({
    title: title.value.trim() || FOCUS_WORDS[focus.value],
    focus: focus.value,
    weeksCount: weeks.value,
    targetSessions: sessions.value,
    includeDeload: deload.value,
  });
  if (saved) emit('close');
  else failed.value = true;
}
</script>

<style scoped>
.form {
  display: grid;
  gap: 11px;
  min-width: 0;
}
</style>
