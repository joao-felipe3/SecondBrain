<!-- "Ajustar trilha" no celular: o que no computador fica no menu do nome do tutor. -->
<template>
  <Teleport to="body">
    <div class="adjust-scrim" @click.self="$emit('close')">
      <section class="adjust-sheet" role="dialog" aria-modal="true" aria-label="Ajustar trilha">
        <h2>Ajustar trilha</h2>
        <p>
          <strong>{{ track.tutor.name }}</strong> · {{ TUTOR_TONE_LABELS[track.tutor.tone] }} ·
          {{ COMPLEXITY_LABELS[track.tutor.complexity] }} ·
          {{ track.privacy.allowAi ? 'IA ativa com filtros' : '100% local' }}
          <template v-if="linkedProjectName"> · Projeto: {{ linkedProjectName }}</template>
        </p>
        <button ref="first" type="button" :disabled="saving" @click="$emit('edit')">
          Meta, tutor e privacidade
        </button>
        <button type="button" :disabled="planning || saving" @click="$emit('plan')">
          {{
            planning
              ? 'Montando o roteiro…'
              : track.modules.length
                ? 'Replanejar o roteiro'
                : 'Gerar roteiro'
          }}
        </button>
        <button type="button" class="is-danger" :disabled="saving" @click="$emit('remove')">
          Excluir trilha
        </button>
        <button type="button" class="is-quiet" @click="$emit('close')">Fechar</button>
      </section>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useBackButton } from '~/composables/ui/useBackButton';
import { COMPLEXITY_LABELS, TUTOR_TONE_LABELS, type StudyTrack } from '../academy.types';

defineProps<{
  track: StudyTrack;
  linkedProjectName: string | null;
  saving: boolean;
  planning: boolean;
}>();
const emit = defineEmits<{ close: []; edit: []; plan: []; remove: [] }>();

useBackButton(() => emit('close'));

const first = ref<HTMLButtonElement | null>(null);
function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && !event.defaultPrevented) emit('close');
}
onMounted(() => {
  first.value?.focus({ preventScroll: true });
  document.addEventListener('keydown', onKeydown);
});
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown));
</script>

<style scoped>
.adjust-scrim {
  position: fixed;
  inset: 0;
  z-index: 1100;
  display: flex;
  align-items: flex-end;
  background: rgb(18 8 3 / 64%);
}

.adjust-sheet {
  display: grid;
  gap: 9px;
  box-sizing: border-box;
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  padding: 15px 16px calc(18px + env(safe-area-inset-bottom, 0px));
  border: 1.5px solid #c99748;
  border-bottom: 0;
  border-radius: 16px 16px 0 0;
  background:
    linear-gradient(#fff8e6c4, #f3e2bac4),
    url(/imagens/phone/cotton.webp) center / 256px;
  box-shadow:
    0 0 0 3px #3a1d0b,
    0 -10px 28px #000a;
  color: #3a2412;
  font-family: var(--font-guild-body);
}

.adjust-sheet h2 {
  margin: 0;
  color: #6b3a12;
  font: 400 1.24rem/1.1 var(--font-guild-title);
}

.adjust-sheet p {
  margin: 0 0 3px;
  color: #6d4c2c;
  font-size: 0.82rem;
  line-height: 1.4;
}

.adjust-sheet button {
  min-height: 48px;
  padding: 0 14px;
  border: 1.25px solid #a67e48;
  border-radius: 10px;
  background: #fffaf0b3;
  box-shadow: 0 2px 4px #46280a2e;
  color: #3a2412;
  font: 600 0.92rem var(--font-guild-body);
  text-align: left;
}

.adjust-sheet button:disabled {
  opacity: 0.55;
}

.adjust-sheet .is-danger {
  border-color: #b9482f;
  color: #9a2413;
}

.adjust-sheet .is-quiet {
  border-color: transparent;
  background: none;
  box-shadow: none;
  color: #6d4c2c;
  text-align: center;
}

.adjust-sheet button:focus-visible {
  outline: 3px solid #b0451f;
}
</style>
