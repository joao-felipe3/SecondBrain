<!-- "Ajustar trilha" no celular: o que no computador fica no menu do nome do tutor. -->
<template>
  <PhoneAcademyBottom title="Ajustar trilha" @close="$emit('close')">
    <p class="adjust-tutor">
      <strong>{{ track.tutor.name }}</strong> · {{ TUTOR_TONE_LABELS[track.tutor.tone] }} ·
      {{ COMPLEXITY_LABELS[track.tutor.complexity] }} ·
      {{ track.privacy.allowAi ? 'IA ativa com filtros' : '100% local' }}
      <template v-if="linkedProjectName"> · Projeto: {{ linkedProjectName }}</template>
    </p>
    <button type="button" class="adjust-act" :disabled="saving" @click="$emit('edit')">
      Meta, tutor e privacidade
    </button>
    <button type="button" class="adjust-act" :disabled="planning || saving" @click="$emit('plan')">
      {{
        planning
          ? 'Montando o roteiro…'
          : track.modules.length
            ? 'Replanejar o roteiro'
            : 'Gerar roteiro'
      }}
    </button>
    <button type="button" class="adjust-act is-danger" :disabled="saving" @click="$emit('remove')">
      Excluir trilha
    </button>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { COMPLEXITY_LABELS, TUTOR_TONE_LABELS, type StudyTrack } from '../academy.types';
import PhoneAcademyBottom from './PhoneAcademyBottom.vue';

defineProps<{
  track: StudyTrack;
  linkedProjectName: string | null;
  saving: boolean;
  planning: boolean;
}>();
defineEmits<{ close: []; edit: []; plan: []; remove: [] }>();
</script>

<style scoped>
.adjust-tutor {
  margin-bottom: 2px;
  color: #6d4c2c;
  font-size: 0.82rem;
  line-height: 1.4;
}

.adjust-act {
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

.adjust-act:disabled {
  opacity: 0.55;
}

.adjust-act.is-danger {
  border-color: #b9482f;
  color: #9a2413;
}
</style>
