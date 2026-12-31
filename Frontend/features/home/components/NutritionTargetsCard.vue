<template>
  <div class="profile-card">
    <h3>🎯 Metas em faixas (Itens 2 e 3)</h3>
    <p class="kitchen-muted">
      Digitadas por você ou pelo seu nutricionista, sempre em <strong>faixas (mín–máx)</strong> e com
      data de início. O app nunca cria nem reduz metas sozinho.
    </p>

    <div v-if="numberlessMode" class="expiring-recipes-box" role="status">
      <p>
        🌿 <strong>Modo sem números ativo:</strong> as metas numéricas de calorias e macros ficam
        ocultas. Você continua usando cardápio, compras, registro e treino normalmente.
      </p>
    </div>

    <template v-else>
      <div class="editor-grid">
        <label>
          <span>Data de início das faixas</span>
          <input v-model="local.effectiveFrom" type="date" class="kitchen-input" @change="emitChange" />
        </label>
        <label>
          <span>Definido por (você ou profissional)</span>
          <input
            v-model="local.prescribedBy"
            type="text"
            class="kitchen-input"
            maxlength="100"
            placeholder="Ex.: Nutricionista ou Própria"
            @input="emitChange"
          />
        </label>
      </div>

      <h4 class="targets-subhead">Faixa padrão diária (opcional)</h4>
      <div class="targets-range-grid">
        <div v-for="m in METRIC_FIELDS" :key="m.key" class="target-range-row">
          <span>{{ m.label }}</span>
          <input
            :value="local.defaultRanges[m.key].min ?? ''"
            type="number"
            min="0"
            placeholder="mín"
            class="kitchen-input"
            :aria-label="`${m.label} mínimo`"
            @input="setRange('defaultRanges', m.key, 'min', $event)"
          />
          <input
            :value="local.defaultRanges[m.key].max ?? ''"
            type="number"
            min="0"
            placeholder="máx"
            class="kitchen-input"
            :aria-label="`${m.label} máximo`"
            @input="setRange('defaultRanges', m.key, 'max', $event)"
          />
        </div>
      </div>

      <label class="kitchen-checkbox">
        <input
          v-model="local.useTrainingDayTargets"
          type="checkbox"
          data-toggle="training-day-targets"
          @change="emitChange"
        />
        <span>
          <strong>Metas diferentes para dia de treino e dia de descanso</strong> (opcional — Item 3)
        </span>
      </label>

      <div v-if="local.useTrainingDayTargets" class="editor-grid">
        <div>
          <h4 class="targets-subhead">🏋️ Dia de treino</h4>
          <div class="targets-range-grid">
            <div v-for="m in METRIC_FIELDS" :key="`t-${m.key}`" class="target-range-row">
              <span>{{ m.short }}</span>
              <input
                :value="local.trainingDayRanges[m.key].min ?? ''"
                type="number"
                min="0"
                placeholder="mín"
                class="kitchen-input"
                @input="setRange('trainingDayRanges', m.key, 'min', $event)"
              />
              <input
                :value="local.trainingDayRanges[m.key].max ?? ''"
                type="number"
                min="0"
                placeholder="máx"
                class="kitchen-input"
                @input="setRange('trainingDayRanges', m.key, 'max', $event)"
              />
            </div>
          </div>
        </div>

        <div>
          <h4 class="targets-subhead">🌿 Dia de descanso</h4>
          <div class="targets-range-grid">
            <div v-for="m in METRIC_FIELDS" :key="`r-${m.key}`" class="target-range-row">
              <span>{{ m.short }}</span>
              <input
                :value="local.restDayRanges[m.key].min ?? ''"
                type="number"
                min="0"
                placeholder="mín"
                class="kitchen-input"
                @input="setRange('restDayRanges', m.key, 'min', $event)"
              />
              <input
                :value="local.restDayRanges[m.key].max ?? ''"
                type="number"
                min="0"
                placeholder="máx"
                class="kitchen-input"
                @input="setRange('restDayRanges', m.key, 'max', $event)"
              />
            </div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { reactive, watch } from 'vue';
import {
  todayDateKeyLocal,
  type MacroTargetRanges,
  type NutritionTargetSettings,
} from '../kitchen.types';

const METRIC_FIELDS = [
  { key: 'kcal' as const, label: 'Calorias (kcal)', short: 'kcal' },
  { key: 'proteinG' as const, label: 'Proteínas (g)', short: 'Prot (g)' },
  { key: 'carbsG' as const, label: 'Carboidratos (g)', short: 'Carb (g)' },
  { key: 'fatG' as const, label: 'Gorduras (g)', short: 'Gord (g)' },
  { key: 'fiberG' as const, label: 'Fibras (g)', short: 'Fibras (g)' },
];

function emptyRanges(): MacroTargetRanges {
  return {
    kcal: { min: null, max: null },
    proteinG: { min: null, max: null },
    carbsG: { min: null, max: null },
    fatG: { min: null, max: null },
    fiberG: { min: null, max: null },
  };
}

function cloneRanges(src?: MacroTargetRanges | null): MacroTargetRanges {
  if (!src) return emptyRanges();
  return {
    kcal: { min: src.kcal?.min ?? null, max: src.kcal?.max ?? null },
    proteinG: { min: src.proteinG?.min ?? null, max: src.proteinG?.max ?? null },
    carbsG: { min: src.carbsG?.min ?? null, max: src.carbsG?.max ?? null },
    fatG: { min: src.fatG?.min ?? null, max: src.fatG?.max ?? null },
    fiberG: { min: src.fiberG?.min ?? null, max: src.fiberG?.max ?? null },
  };
}

const props = defineProps<{
  modelValue: NutritionTargetSettings | null | undefined;
  numberlessMode: boolean;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: NutritionTargetSettings];
}>();

const local = reactive({
  effectiveFrom: todayDateKeyLocal(),
  prescribedBy: '',
  defaultRanges: emptyRanges(),
  useTrainingDayTargets: false,
  trainingDayRanges: emptyRanges(),
  restDayRanges: emptyRanges(),
});

watch(
  () => props.modelValue,
  (val) => {
    local.effectiveFrom = val?.effectiveFrom || todayDateKeyLocal();
    local.prescribedBy = val?.prescribedBy || '';
    local.defaultRanges = cloneRanges(val?.defaultRanges);
    local.useTrainingDayTargets = val?.useTrainingDayTargets === true;
    local.trainingDayRanges = cloneRanges(val?.trainingDayRanges);
    local.restDayRanges = cloneRanges(val?.restDayRanges);
  },
  { immediate: true },
);

function parseOpt(event: Event): number | null {
  const raw = (event.target as HTMLInputElement).value.trim();
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function setRange(
  bucket: 'defaultRanges' | 'trainingDayRanges' | 'restDayRanges',
  key: keyof MacroTargetRanges,
  bound: 'min' | 'max',
  event: Event,
) {
  local[bucket][key][bound] = parseOpt(event);
  emitChange();
}

function emitChange() {
  emit('update:modelValue', {
    effectiveFrom: local.effectiveFrom || todayDateKeyLocal(),
    prescribedBy: local.prescribedBy,
    defaultRanges: cloneRanges(local.defaultRanges),
    useTrainingDayTargets: local.useTrainingDayTargets,
    trainingDayRanges: local.useTrainingDayTargets ? cloneRanges(local.trainingDayRanges) : null,
    restDayRanges: local.useTrainingDayTargets ? cloneRanges(local.restDayRanges) : null,
  });
}
</script>
