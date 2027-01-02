<!-- Um ciclo novo: o nome, o que se quer dele e as duas datas. -->
<template>
  <PhoneAcademyBottom title="Novo ciclo" close-text="" @close="$emit('close')">
    <form class="form" @submit.prevent="submit">
      <label class="lf-field">
        Nome
        <input
          v-model="title"
          class="lf-input"
          maxlength="120"
          autocomplete="off"
          placeholder="Ex.: Força do verão"
        />
      </label>
      <label class="lf-field">
        O que quero no fim
        <input
          v-model="goal"
          class="lf-input"
          maxlength="260"
          autocomplete="off"
          placeholder="Ex.: Correr 10 km sem parar"
        />
      </label>
      <div class="tp-pair">
        <label class="lf-field">Começa<input v-model="startDate" class="lf-input" type="date" /></label>
        <label class="lf-field">
          Termina<input v-model="targetDate" class="lf-input" type="date" :min="startDate" />
        </label>
      </div>
      <p class="lf-small" role="status">{{ hint }}</p>
      <p v-if="failed && !busy && error" class="lf-notice is-error" role="alert">{{ error }}</p>
      <div class="lf-row">
        <button type="button" class="lf-plain" @click="$emit('close')">Cancelar</button>
        <button type="submit" class="lf-go" :disabled="busy || !title.trim() || !weeks">
          {{ busy ? 'Criando…' : 'Criar ciclo' }}
        </button>
      </div>
    </form>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import { shiftDateKey, todayMondayKey } from '~/features/home/kitchen.types';
import { plural } from '../phoneTrainingPages';

const props = defineProps<{
  /** o ciclo que deixa de ser o ativo quando este nasce */
  active: string;
  busy: boolean;
  error: string | null;
  save: (payload: Record<string, unknown>) => Promise<unknown>;
}>();
const emit = defineEmits<{ close: [] }>();

const title = ref('');
const goal = ref('');
const startDate = ref(todayMondayKey());
const targetDate = ref(shiftDateKey(startDate.value, 84));

/** zero quando as datas não formam um ciclo */
const weeks = computed(() => {
  const days = (Date.parse(targetDate.value) - Date.parse(startDate.value)) / 86_400_000;
  return days >= 7 ? Math.round(days / 7) : 0;
});
const hint = computed(() => {
  if (!weeks.value) return 'O fim precisa ser pelo menos uma semana depois do começo.';
  const other = props.active ? ` "${props.active}" continua guardado, mas deixa de ser o ativo.` : '';
  return `São ${plural(weeks.value, 'semana', 'semanas')}.${other}`;
});

const failed = ref(false);
async function submit() {
  if (props.busy || !title.value.trim() || !weeks.value) return;
  failed.value = false;
  const saved = await props.save({
    title: title.value.trim(),
    goal: goal.value.trim(),
    startDate: startDate.value,
    targetDate: targetDate.value,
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

.tp-pair .lf-field {
  grid-template-columns: minmax(0, 1fr);
}

.tp-pair .lf-input {
  min-width: 0;
  padding-inline: 9px;
}
</style>
