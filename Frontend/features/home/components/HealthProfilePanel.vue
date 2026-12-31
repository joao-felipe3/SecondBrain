<template>
  <section class="kitchen-panel" aria-label="Perfil de saúde, rotina e privacidade">
    <form class="profile-form" @submit.prevent="submitProfile">
      <div class="profile-card">
        <h3>🧭 Perfil alimentar e de treino</h3>
        <p class="kitchen-muted">
          As metas são suas ou do profissional que te acompanha. O app organiza sua rotina e logística,
          sem receitar dieta nem reduzir metas sozinho.
        </p>

        <div class="editor-grid">
          <label>
            <span>Objetivo principal</span>
            <select v-model="draft.goal" class="kitchen-select">
              <option v-for="(label, key) in GOAL_LABELS" :key="key" :value="key">
                {{ label }}
              </option>
            </select>
          </label>

          <label>
            <span>Nota sobre o objetivo</span>
            <input
              v-model="draft.goalNote"
              type="text"
              class="kitchen-input"
              maxlength="240"
              placeholder="Ex.: Garantir almoço pronto nos dias de escritório"
            />
          </label>

          <label>
            <span>Alergias (separadas por vírgula)</span>
            <input
              v-model="draft.allergiesText"
              type="text"
              class="kitchen-input"
              placeholder="Ex.: amendoim, camarão"
            />
          </label>

          <label>
            <span>Restrições alimentares</span>
            <input
              v-model="draft.restrictionsText"
              type="text"
              class="kitchen-input"
              placeholder="Ex.: sem lactose, vegetariano"
            />
          </label>

          <label>
            <span>Alimentos que não gosta</span>
            <input
              v-model="draft.dislikesText"
              type="text"
              class="kitchen-input"
              placeholder="Ex.: coentro, fígado, jiló"
            />
          </label>

          <label>
            <span>Equipamento disponível para treino</span>
            <input
              v-model="draft.equipmentText"
              type="text"
              class="kitchen-input"
              placeholder="Ex.: academia completa, halteres em casa, barra fixa"
            />
          </label>
        </div>

        <div class="training-days-block">
          <span>Dias possíveis de treino</span>
          <div class="training-days-pills">
            <button
              v-for="(label, dow) in WEEKDAY_NAMES"
              :key="dow"
              type="button"
              class="filter-pill"
              :class="{ 'is-active': draft.trainingDays.includes(dow) }"
              @click="toggleTrainingDay(dow)"
            >
              {{ label }}
            </button>
          </div>
        </div>
      </div>

      <NutritionTargetsCard v-model="draft.nutritionTargets" :numberless-mode="draft.numberlessMode" />

      <div class="profile-card">
        <h3>🛡️ Conforto e Privacidade (Item 36)</h3>

        <label class="kitchen-checkbox">
          <input v-model="draft.numberlessMode" type="checkbox" data-toggle="numberless-mode" />
          <span>
            <strong>Modo sem números:</strong> usar cardápio, compras e treino sem exibir calorias, peso
            nem custos numéricos
          </span>
        </label>

        <label class="kitchen-checkbox">
          <input v-model="draft.allowHealthAi" type="checkbox" data-toggle="allow-health-ai" />
          <span>
            <strong>Autorizar IA nos dados de saúde:</strong> desligado por padrão — quando desmarcado,
            nenhum dado da Cozinha ou Treino sai para modelos de IA
          </span>
        </label>

        <label class="kitchen-checkbox">
          <input
            v-model="draft.measurementRemindersEnabled"
            type="checkbox"
            data-toggle="measurement-reminders"
          />
          <span>
            <strong>Lembrete de medidas corporais (Item 35):</strong> desligado por padrão — ative apenas
            se desejar lembrete calmo para registrar medidas em tendência
          </span>
        </label>

        <div class="editor-footer">
          <button type="submit" class="kitchen-btn is-primary" :disabled="busy">
            Salvar perfil e privacidade
          </button>
          <button
            type="button"
            class="kitchen-btn is-secondary"
            :disabled="busy"
            data-action="export-health"
            @click="emit('export-data')"
          >
            📦 Exportar dados (JSON)
          </button>
        </div>

        <div class="danger-zone">
          <div>
            <strong>Apagar todos os dados de alimentação e perfil</strong>
            <p class="kitchen-muted">
              Remove perfil, receitas, cardápios, registros, revisões semanais e medidas salvos
              imediatamente. Você pode exportar antes.
            </p>
          </div>
          <button
            v-if="!confirmDelete"
            type="button"
            class="kitchen-btn is-danger is-sm"
            :disabled="busy"
            @click="confirmDelete = true"
          >
            Apagar tudo
          </button>
          <div v-else class="danger-confirm">
            <button
              type="button"
              class="kitchen-btn is-danger is-sm"
              :disabled="busy"
              data-action="confirm-delete-health"
              @click="handleDeleteAll"
            >
              Confirmar exclusão total
            </button>
            <button type="button" class="kitchen-btn is-ghost is-sm" @click="confirmDelete = false">
              Cancelar
            </button>
          </div>
        </div>
      </div>
    </form>
  </section>
</template>

<script setup lang="ts">
import { reactive, ref, watch } from 'vue';
import {
  GOAL_LABELS,
  WEEKDAY_NAMES,
  type HealthGoal,
  type HealthProfile,
  type NutritionTargetSettings,
} from '../kitchen.types';
import NutritionTargetsCard from './NutritionTargetsCard.vue';

const props = defineProps<{
  profile: HealthProfile;
  busy: boolean;
}>();

const emit = defineEmits<{
  'save-profile': [payload: Partial<HealthProfile>];
  'export-data': [];
  'delete-all-data': [];
}>();

const confirmDelete = ref(false);

const draft = reactive({
  goal: 'maintain' as HealthGoal,
  goalNote: '',
  allergiesText: '',
  restrictionsText: '',
  dislikesText: '',
  equipmentText: '',
  trainingDays: [1, 3, 5] as number[],
  numberlessMode: false,
  measurementRemindersEnabled: false,
  allowHealthAi: false,
  nutritionTargets: null as NutritionTargetSettings | null,
});

function splitCsv(text: string): string[] {
  return text
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

watch(
  () => props.profile,
  (p) => {
    draft.goal = p.goal;
    draft.goalNote = p.goalNote;
    draft.allergiesText = p.allergies.join(', ');
    draft.restrictionsText = p.restrictions.join(', ');
    draft.dislikesText = p.dislikes.join(', ');
    draft.equipmentText = p.equipment.join(', ');
    draft.trainingDays = [...p.trainingDays];
    draft.numberlessMode = p.numberlessMode;
    draft.measurementRemindersEnabled = p.measurementRemindersEnabled === true;
    draft.allowHealthAi = p.privacy.allowHealthAi;
    draft.nutritionTargets = p.nutritionTargets ?? null;
  },
  { immediate: true },
);

function toggleTrainingDay(dow: number) {
  if (draft.trainingDays.includes(dow)) {
    draft.trainingDays = draft.trainingDays.filter((d) => d !== dow);
  } else {
    draft.trainingDays = [...draft.trainingDays, dow].sort((a, b) => a - b);
  }
}

function submitProfile() {
  emit('save-profile', {
    goal: draft.goal,
    goalNote: draft.goalNote,
    allergies: splitCsv(draft.allergiesText),
    restrictions: splitCsv(draft.restrictionsText),
    dislikes: splitCsv(draft.dislikesText),
    equipment: splitCsv(draft.equipmentText),
    trainingDays: draft.trainingDays,
    numberlessMode: draft.numberlessMode,
    measurementRemindersEnabled: draft.measurementRemindersEnabled,
    privacy: { allowHealthAi: draft.allowHealthAi },
    ...(draft.nutritionTargets ? { nutritionTargets: draft.nutritionTargets } : {}),
  });
}

function handleDeleteAll() {
  confirmDelete.value = false;
  emit('delete-all-data');
}
</script>
