<!-- O nome do tutor no velino: o menu com os ajustes da trilha no computador. No celular é `PhoneAcademyAdjust`. -->
<template>
  <div class="vel-tutor" @keydown.esc="open = false">
    <button type="button" class="vel-tag" :aria-expanded="open" @click="open = !open">
      {{ track.tutor.name }} <span aria-hidden="true">▾</span>
    </button>
    <div v-if="open" class="vel-menu" @click="open = false">
      <p>
        {{ TUTOR_TONE_LABELS[track.tutor.tone] }} · {{ COMPLEXITY_LABELS[track.tutor.complexity] }} ·
        {{ track.privacy.allowAi ? 'IA ativa com filtros' : '100% local' }}
        <template v-if="linkedProjectName"> · Projeto: {{ linkedProjectName }}</template>
      </p>
      <button type="button" :disabled="saving" @click="$emit('edit')">Tutor e privacidade</button>
      <button type="button" :disabled="planning || saving" @click="$emit('plan')">
        {{
          planning ? 'Montando plano…' : track.modules.length ? 'Replanejar roadmap' : 'Gerar roadmap'
        }}
      </button>
      <button type="button" class="is-danger" :disabled="saving" @click="$emit('remove')">
        Excluir trilha
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { COMPLEXITY_LABELS, TUTOR_TONE_LABELS, type StudyTrack } from '../academy.types';

defineProps<{
  track: StudyTrack;
  linkedProjectName: string | null;
  saving: boolean;
  planning: boolean;
}>();
defineEmits<{ edit: []; plan: []; remove: [] }>();

const open = ref(false);
</script>
