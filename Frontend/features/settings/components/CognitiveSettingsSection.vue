<template>
  <div class="cog-settings">
    <h3 class="cfg-heading">Arquitetura Cognitiva & Fluxo</h3>
    <p class="cfg-hint">
      Ajuste os limites visuais e módulos opcionais para reduzir fadiga mental e manter o foco no
      essencial.
    </p>

    <div class="cfg-field">
      <label class="cfg-label">
        Limite visível por coluna (7±2): <strong>{{ visibleLimit }}</strong> itens
      </label>
      <v-slider
        :model-value="visibleLimit"
        :min="5"
        :max="9"
        :step="1"
        thumb-label
        color="#8b4513"
        hide-details
        @update:model-value="emit('update:visibleLimit', Number($event))"
      />
    </div>

    <div class="cfg-field">
      <label class="cfg-label">
        Chunking automático em projetos com mais de <strong>{{ chunkingThreshold }}</strong> tarefas
      </label>
      <v-slider
        :model-value="chunkingThreshold"
        :min="5"
        :max="20"
        :step="1"
        thumb-label
        color="#8b4513"
        hide-details
        @update:model-value="emit('update:chunkingThreshold', Number($event))"
      />
    </div>

    <v-checkbox
      :model-value="microCelebrationEnabled"
      label="Selo de cera ao concluir missões"
      hint="O selo bate na folha quando a missão é cumprida. O som do carimbo segue o botão 🔊"
      persistent-hint
      color="#8b4513"
      @update:model-value="emit('update:microCelebrationEnabled', Boolean($event))"
    />

    <div class="cog-modules">
      <p class="cfg-label">Módulos cognitivos ativos</p>
      <v-checkbox
        v-for="mod in MODULE_LABELS"
        :key="mod.key"
        :model-value="enabledModules[mod.key]"
        :label="mod.label"
        density="compact"
        hide-details
        color="#8b4513"
        @update:model-value="toggleModule(mod.key, Boolean($event))"
      />
    </div>

    <LearnedPreferencesCard
      :model-value="learnedPreferences"
      @update:model-value="emit('update:learnedPreferences', $event)"
    />

    <div class="cog-reward">
      <p class="cfg-label">Função de recompensa do aprendizado</p>
      <LearningRewardControls
        :config="effective.learningReward"
        :busy="savingReward"
        tone="light"
        @update="saveReward"
        @reset="saveReward(DEFAULT_LEARNING_REWARD)"
      />
      <p v-if="rewardError" class="cfg-hint" role="alert">{{ rewardError }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import LearningRewardControls from '~/features/mirror/components/LearningRewardControls.vue';
import LearnedPreferencesCard from '~/features/settings/components/LearnedPreferencesCard.vue';
import {
  DEFAULT_LEARNING_REWARD,
  useSettings,
  type CognitiveModuleKey,
  type EnabledModulesMap,
  type LearnedPreferences,
  type LearningRewardConfig,
} from '~/composables/useSettings';

const props = defineProps<{
  visibleLimit: number;
  chunkingThreshold: number;
  microCelebrationEnabled: boolean;
  enabledModules: EnabledModulesMap;
  learnedPreferences?: LearnedPreferences;
}>();

const emit = defineEmits<{
  (e: 'update:visibleLimit', val: number): void;
  (e: 'update:chunkingThreshold', val: number): void;
  (e: 'update:microCelebrationEnabled', val: boolean): void;
  (e: 'update:enabledModules', val: EnabledModulesMap): void;
  (e: 'update:learnedPreferences', val: LearnedPreferences): void;
}>();

const MODULE_LABELS: Array<{ key: CognitiveModuleKey; label: string }> = [
  { key: 'woop', label: 'Template WOOP (Desejo → Plano Se-Então)' },
  { key: 'brainDump', label: 'Caixa de Descarga (Brain Dump)' },
  { key: 'deepWorkScore', label: 'Placar de Deep Work (4h/dia)' },
  { key: 'variableRewards', label: 'Recompensa variável ao concluir' },
  { key: 'freshStart', label: 'Marcos de Recomeço (Fresh Start)' },
];

const { effective, updateSettings } = useSettings();
const savingReward = ref(false);
const rewardError = ref('');

function toggleModule(key: CognitiveModuleKey, checked: boolean) {
  emit('update:enabledModules', { ...props.enabledModules, [key]: checked });
}

async function saveReward(patch: Partial<LearningRewardConfig>) {
  savingReward.value = true;
  rewardError.value = '';
  try {
    await updateSettings(undefined, {
      learningReward: { ...effective.value.learningReward, ...patch } as LearningRewardConfig,
    });
  } catch {
    rewardError.value = 'Não foi possível salvar os sinais agora.';
  } finally {
    savingReward.value = false;
  }
}
</script>

<style scoped>
.cog-settings {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.cog-modules {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}
.cog-reward {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  padding-top: 0.6rem;
  border-top: 1px solid rgba(139, 69, 19, 0.2);
}
</style>
