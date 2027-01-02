<!-- Encerrar: o resumo do que foi feito, o nome do treino e as duas saídas, guardar ou descartar. -->
<template>
  <PhoneAcademyBottom title="Encerrar o treino" close-text="Continuar treinando" @close="$emit('close')">
    <p class="lf-text">{{ summary }}</p>
    <label class="lf-field">
      Nome do treino
      <input
        :value="draft.title"
        type="text"
        maxlength="120"
        class="lf-input"
        @input="$emit('rename', ($event.target as HTMLInputElement).value)"
      />
    </label>
    <p v-if="tried && !busy && error" class="lf-notice is-error" role="alert">{{ error }}</p>
    <div class="lf-row">
      <button type="button" class="lf-plain is-danger" :disabled="busy" @click="discard">
        Descartar
      </button>
      <button type="button" class="lf-go" :disabled="busy || !done" @click="finish">
        {{ busy ? 'Guardando…' : 'Guardar treino' }}
      </button>
    </div>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { askConfirm } from '~/composables/ui/useConfirm';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import type { ActiveWorkoutDraft } from '../training.types';
import { clockText } from '../phoneTraining';

const props = defineProps<{
  draft: ActiveWorkoutDraft;
  elapsed: number;
  busy: boolean;
  error: string | null;
}>();
const emit = defineEmits<{ close: []; rename: [title: string]; finish: []; discard: [] }>();

const sets = computed(() => props.draft.exercises.flatMap((ex) => ex.sets));
const done = computed(() => sets.value.filter((set) => set.completed).length);
const summary = computed(() => {
  if (!done.value) return 'Nenhuma série feita ainda. Você pode descartar sem problema.';
  const left = sets.value.length - done.value;
  const time = clockText(props.elapsed);
  return left
    ? `${done.value} de ${sets.value.length} séries em ${time}. As que faltam ficam de fora.`
    : `Todas as ${done.value} séries feitas em ${time}.`;
});

/** um erro de antes (a evolução que não carregou) não é deste treino */
const tried = ref(false);
function finish() {
  tried.value = true;
  emit('finish');
}

async function discard() {
  const sure =
    !done.value ||
    (await askConfirm({
      title: 'Descartar o treino?',
      message: `As ${done.value} séries feitas hoje não serão guardadas.`,
      confirmText: 'Descartar',
      danger: true,
    }));
  if (sure) emit('discard');
}
</script>
