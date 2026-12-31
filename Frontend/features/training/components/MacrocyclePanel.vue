<template>
  <section class="kitchen-panel" aria-label="Macrociclos e mesociclos de treino">
    <div class="kitchen-toolbar">
      <div>
        <strong>Periodização do Treino (Macro → Meso → Semanas)</strong>
        <p class="kitchen-muted">
          O mesmo conceito de ondas e semana leve da Fase 15, em tela própria para o treino físico.
        </p>
      </div>
      <button type="button" class="kitchen-btn is-primary" @click="showMacroForm = !showMacroForm">
        {{ showMacroForm ? 'Fechar' : '+ Novo macrociclo' }}
      </button>
    </div>

    <form v-if="showMacroForm" class="recipe-form" @submit.prevent="submitMacro">
      <h3>Novo Macrociclo</h3>
      <div class="editor-grid">
        <label>
          <span>Nome do macrociclo *</span>
          <input
            v-model="macroForm.title"
            type="text"
            class="kitchen-input"
            required
            maxlength="120"
            placeholder="Ex.: Temporada Força e Base 2027"
          />
        </label>
        <label>
          <span>Objetivo principal</span>
          <input
            v-model="macroForm.goal"
            type="text"
            class="kitchen-input"
            maxlength="260"
            placeholder="Ex.: Construir base aeróbica e ganhar força geral"
          />
        </label>
        <label>
          <span>Início</span>
          <input v-model="macroForm.startDate" type="date" class="kitchen-input" required />
        </label>
        <label>
          <span>Data-alvo *</span>
          <input v-model="macroForm.targetDate" type="date" class="kitchen-input" required />
        </label>
      </div>
      <div class="editor-footer">
        <button type="submit" class="kitchen-btn is-primary" :disabled="busy || !macroForm.title.trim()">
          Criar macrociclo
        </button>
      </div>
    </form>

    <article v-for="macro in macrocycles" :key="macro.id" class="profile-card">
      <div class="prep-head-row">
        <div>
          <h3>
            {{ macro.title }}
            <span v-if="macro.active" class="wing-pill is-open">Ativo</span>
          </h3>
          <p class="kitchen-muted">
            {{ macro.goal || 'Sem objetivo descrito' }} · {{ formatShortDate(macro.startDate) }} →
            {{ formatShortDate(macro.targetDate) }}
          </p>
        </div>
        <div class="template-item-actions">
          <button
            type="button"
            class="kitchen-btn is-secondary is-sm"
            :data-add-meso="macro.id"
            @click="openMesoForm(macro.id)"
          >
            + Mesociclo
          </button>
          <button
            type="button"
            class="kitchen-btn is-ghost is-sm"
            aria-label="Excluir macrociclo"
            :disabled="busy"
            @click="emit('delete-macro', macro.id)"
          >
            🗑️
          </button>
        </div>
      </div>

      <form
        v-if="mesoTargetMacroId === macro.id"
        class="slot-editor"
        @submit.prevent="submitMeso(macro.id)"
      >
        <div class="editor-grid">
          <label>
            <span>Nome do mesociclo *</span>
            <input
              v-model="mesoForm.title"
              type="text"
              class="kitchen-input"
              required
              placeholder="Ex.: Bloco 1 — Hipertrofia base"
            />
          </label>
          <label>
            <span>Foco</span>
            <select v-model="mesoForm.focus" class="kitchen-select">
              <option v-for="(label, key) in FOCUS_LABELS" :key="key" :value="key">{{ label }}</option>
            </select>
          </label>
          <label>
            <span>Semanas (1 a 12)</span>
            <input
              v-model.number="mesoForm.weeksCount"
              type="number"
              min="1"
              max="12"
              class="kitchen-input"
            />
          </label>
          <label>
            <span>Sessões/semana</span>
            <input
              v-model.number="mesoForm.targetSessions"
              type="number"
              min="1"
              max="10"
              class="kitchen-input"
            />
          </label>
        </div>
        <label class="kitchen-checkbox">
          <input v-model="mesoForm.includeDeload" type="checkbox" />
          <span>Incluir semana leve (deload) automaticamente</span>
        </label>
        <div class="editor-footer">
          <button
            type="submit"
            class="kitchen-btn is-primary is-sm"
            :disabled="busy || !mesoForm.title.trim()"
          >
            Adicionar mesociclo
          </button>
          <button type="button" class="kitchen-btn is-ghost is-sm" @click="mesoTargetMacroId = null">
            Cancelar
          </button>
        </div>
      </form>

      <div v-if="macro.mesocycles.length > 0" class="meso-list">
        <div v-for="meso in macro.mesocycles" :key="meso.id" class="meso-card">
          <header class="recipe-card-head">
            <div>
              <h4>{{ meso.order }}. {{ meso.title }} · {{ FOCUS_LABELS[meso.focus] }}</h4>
              <p class="kitchen-muted">
                Início {{ formatShortDate(meso.startDate) }} · {{ meso.weeksCount }} semanas
              </p>
            </div>
            <button
              type="button"
              class="kitchen-btn is-ghost is-xs"
              aria-label="Remover mesociclo"
              :disabled="busy"
              @click="emit('delete-meso', macro.id, meso.id)"
            >
              ✕
            </button>
          </header>

          <div class="meso-weeks-grid">
            <div
              v-for="w in meso.weeks"
              :key="w.weekNumber"
              class="meso-week-chip"
              :class="`is-${w.intensity}`"
            >
              <strong>Sem {{ w.weekNumber }} ({{ formatShortDate(w.weekStart) }})</strong>
              <span>{{ INTENSITY_LABELS[w.intensity] }}</span>
              <small>{{ w.volumePercent }}% vol · RPE {{ w.targetRpe }} · {{ w.targetSessions }}x</small>
              <button
                type="button"
                class="kitchen-btn is-ghost is-xs"
                :disabled="busy"
                @click="cycleWeekIntensity(macro.id, meso.id, w.weekNumber, w.intensity)"
              >
                Alternar carga
              </button>
            </div>
          </div>
        </div>
      </div>
      <p v-else class="kitchen-muted">
        Adicione o primeiro mesociclo (ex.: 4 semanas de força ou base aeróbica com semana leve).
      </p>
    </article>

    <div v-if="macrocycles.length === 0" class="kitchen-empty">
      <p>
        Nenhum macrociclo criado ainda. Defina seu objetivo e data-alvo acima para organizar seus
        mesociclos e semanas leves.
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue';
import { formatShortDate, shiftDateKey, todayMondayKey } from '~/features/home/kitchen.types';
import {
  FOCUS_LABELS,
  INTENSITY_LABELS,
  type MacrocycleItem,
  type MesocycleFocus,
  type TrainingWeekIntensity,
} from '../training.types';

defineProps<{
  macrocycles: MacrocycleItem[];
  busy: boolean;
}>();

const emit = defineEmits<{
  'create-macro': [payload: Record<string, unknown>];
  'delete-macro': [id: string];
  'add-meso': [macroId: string, payload: Record<string, unknown>];
  'update-week': [macroId: string, mesoId: string, weekNumber: number, payload: Record<string, unknown>];
  'delete-meso': [macroId: string, mesoId: string];
}>();

const showMacroForm = ref(false);
const mesoTargetMacroId = ref<string | null>(null);

const start = todayMondayKey();
const macroForm = reactive({
  title: '',
  goal: '',
  startDate: start,
  targetDate: shiftDateKey(start, 84),
});

const mesoForm = reactive({
  title: '',
  focus: 'hypertrophy' as MesocycleFocus,
  weeksCount: 4,
  targetSessions: 3,
  includeDeload: true,
});

function submitMacro() {
  if (!macroForm.title.trim() || !macroForm.targetDate) return;
  emit('create-macro', { ...macroForm, title: macroForm.title.trim(), goal: macroForm.goal.trim() });
  macroForm.title = '';
  macroForm.goal = '';
  showMacroForm.value = false;
}

function openMesoForm(macroId: string) {
  mesoTargetMacroId.value = mesoTargetMacroId.value === macroId ? null : macroId;
}

function submitMeso(macroId: string) {
  if (!mesoForm.title.trim()) return;
  emit('add-meso', macroId, { ...mesoForm, title: mesoForm.title.trim() });
  mesoForm.title = '';
  mesoTargetMacroId.value = null;
}

function cycleWeekIntensity(
  macroId: string,
  mesoId: string,
  weekNumber: number,
  current: TrainingWeekIntensity,
) {
  const next: TrainingWeekIntensity =
    current === 'medium' ? 'heavy' : current === 'heavy' ? 'light' : 'medium';
  const map = {
    light: { intensity: 'light', volumePercent: 60, targetRpe: 6, isDeload: true },
    medium: { intensity: 'medium', volumePercent: 100, targetRpe: 7.5, isDeload: false },
    heavy: { intensity: 'heavy', volumePercent: 115, targetRpe: 8.5, isDeload: false },
  } as const;
  emit('update-week', macroId, mesoId, weekNumber, map[next]);
}
</script>
