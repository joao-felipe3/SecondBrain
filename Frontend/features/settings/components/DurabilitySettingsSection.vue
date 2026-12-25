<template>
  <div class="durability-settings">
    <v-checkbox
      v-model="durabilityEnabledModel"
      label="Ativar Durabilidade (Sono, Alimentação e Ordem)"
      hint="Desligada por padrão e separada da Vida. Ao ligar, o passado é perdoado. A Ordem baixa nos dias sem nenhum Upkeep; ausência e pausa não contam."
      persistent-hint
      :color="accent"
      :disabled="!gamificationEnabled"
    />
    <div v-if="durabilityEnabledModel" class="cfg-slider">
      <label class="cfg-slider-label">
        Dificuldade mínima da missão profunda: <strong>{{ minDiffModel }}</strong>
      </label>
      <v-slider
        v-model="minDiffModel"
        :min="1"
        :max="5"
        :step="1"
        :color="accent"
        :disabled="!gamificationEnabled"
      />
    </div>
    <div v-if="durabilityEnabledModel" class="cfg-slider">
      <label class="cfg-slider-label">
        Pomodoros planejados mínimos da missão profunda: <strong>{{ minPomosModel }}</strong>
      </label>
      <v-slider
        v-model="minPomosModel"
        :min="1"
        :max="12"
        :step="1"
        :color="accent"
        :disabled="!gamificationEnabled"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{
  durabilityEnabled: boolean;
  deepMissionMinDifficulty: number;
  deepMissionMinPomodoros: number;
  gamificationEnabled: boolean;
  accent: string;
}>();

const emit = defineEmits<{
  'update:durabilityEnabled': [value: boolean];
  'update:deepMissionMinDifficulty': [value: number];
  'update:deepMissionMinPomodoros': [value: number];
}>();

const durabilityEnabledModel = computed({
  get: () => props.durabilityEnabled,
  set: (v: boolean) => emit('update:durabilityEnabled', v),
});

const minDiffModel = computed({
  get: () => props.deepMissionMinDifficulty,
  set: (v: number) => emit('update:deepMissionMinDifficulty', v),
});

const minPomosModel = computed({
  get: () => props.deepMissionMinPomodoros,
  set: (v: number) => emit('update:deepMissionMinPomodoros', v),
});
</script>
