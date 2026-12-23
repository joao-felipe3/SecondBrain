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

    <div class="cfg-field">
      <label class="cfg-label">Visualização padrão de tarefas</label>
      <div class="cog-views">
        <button
          v-for="opt in VIEW_OPTIONS"
          :key="opt.value"
          type="button"
          class="cog-view-btn"
          :class="{ 'is-active': defaultTasksView === opt.value }"
          @click="emit('update:defaultTasksView', opt.value)"
        >
          {{ opt.label }}
        </button>
      </div>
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
  </div>
</template>

<script setup lang="ts">
import LearnedPreferencesCard from '~/features/settings/components/LearnedPreferencesCard.vue';
import type {
  CognitiveModuleKey,
  DefaultTasksView,
  EnabledModulesMap,
  LearnedPreferences,
} from '~/composables/useSettings';

const props = defineProps<{
  visibleLimit: number;
  chunkingThreshold: number;
  defaultTasksView: DefaultTasksView;
  microCelebrationEnabled: boolean;
  enabledModules: EnabledModulesMap;
  learnedPreferences?: LearnedPreferences;
}>();

const emit = defineEmits<{
  (e: 'update:visibleLimit', val: number): void;
  (e: 'update:chunkingThreshold', val: number): void;
  (e: 'update:defaultTasksView', val: DefaultTasksView): void;
  (e: 'update:microCelebrationEnabled', val: boolean): void;
  (e: 'update:enabledModules', val: EnabledModulesMap): void;
  (e: 'update:learnedPreferences', val: LearnedPreferences): void;
}>();

const VIEW_OPTIONS: Array<{ value: DefaultTasksView; label: string }> = [
  { value: 'mural', label: 'Mural (/tasks)' },
  { value: 'day', label: 'Gabinete do Dia (/day)' },
  { value: 'list', label: 'Lista compacta' },
];

const MODULE_LABELS: Array<{ key: CognitiveModuleKey; label: string }> = [
  { key: 'woop', label: 'Template WOOP (Desejo → Plano Se-Então)' },
  { key: 'brainDump', label: 'Caixa de Descarga (Brain Dump)' },
  { key: 'deepWorkScore', label: 'Placar de Deep Work (4h/dia)' },
  { key: 'variableRewards', label: 'Recompensa variável ao concluir' },
  { key: 'freshStart', label: 'Marcos de Recomeço (Fresh Start)' },
];

function toggleModule(key: CognitiveModuleKey, checked: boolean) {
  emit('update:enabledModules', { ...props.enabledModules, [key]: checked });
}
</script>

<style scoped>
.cog-settings {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.cog-views {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
  margin-top: 0.3rem;
}
.cog-view-btn {
  padding: 0.35rem 0.75rem;
  border-radius: 6px;
  border: 1px solid rgba(139, 69, 19, 0.35);
  background: rgba(255, 255, 255, 0.4);
  font-size: 0.82rem;
  cursor: pointer;
}
.cog-view-btn.is-active {
  background: #8b4513;
  color: #fff8e8;
  border-color: #8b4513;
}
.cog-modules {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}
</style>
