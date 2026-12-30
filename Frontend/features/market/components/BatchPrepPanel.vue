<template>
  <section class="kitchen-panel" aria-label="Dia de cozinhar e lembretes na véspera">
    <div class="profile-card">
      <div class="prep-head-row">
        <div>
          <h3>🥘 Dia de Cozinhar (lote da semana {{ formatShortDate(plan.weekStart) }})</h3>
          <p class="kitchen-muted">
            Sequência ordenada de preparo, divisão geladeira/congelador e bloco reservado na sua Rotina
            Invisível.
          </p>
        </div>

        <span v-if="plan.routineCommitmentId" class="wing-pill is-open" data-routine-reserved="true">
          ✅ Reservado na Rotina
        </span>
      </div>

      <div class="editor-grid">
        <label>
          <span>Data do Dia de Cozinhar</span>
          <input v-model="draft.prepDate" type="date" class="kitchen-input" />
        </label>
        <label>
          <span>Horário de início</span>
          <input v-model="draft.startTime" type="time" class="kitchen-input" />
        </label>
        <label>
          <span>Duração do bloco (min)</span>
          <input
            v-model.number="draft.durationMinutes"
            type="number"
            min="15"
            max="360"
            step="15"
            class="kitchen-input"
          />
        </label>
      </div>

      <div class="editor-footer">
        <button
          type="button"
          class="kitchen-btn is-secondary"
          :disabled="busy"
          data-action="generate-prep"
          @click="handleGenerate"
        >
          🔄 Recalcular sequência do lote
        </button>
        <button
          type="button"
          class="kitchen-btn is-primary"
          :disabled="busy"
          data-action="reserve-routine"
          @click="handleReserve"
        >
          📅 {{ plan.routineCommitmentId ? 'Atualizar bloco na Rotina' : 'Reservar bloco na Rotina' }}
        </button>
      </div>

      <ol v-if="plan.steps.length > 0" class="prep-steps-list">
        <li
          v-for="step in plan.steps"
          :key="step.id"
          class="prep-step-row"
          :class="{ 'is-done': step.done }"
        >
          <label class="market-item-main">
            <input
              type="checkbox"
              :checked="step.done"
              :disabled="busy"
              :data-prep-step="step.id"
              @change="onStepChange(step.id, $event)"
            />
            <div>
              <div class="slot-time-title">
                <span class="slot-time">{{ PREP_PHASE_LABELS[step.phase] }}</span>
                <strong>{{ step.recipeTitle }}</strong>
                <span class="context-chip">⏱️ {{ step.estimatedMinutes }} min</span>
                <span v-if="step.fridgePortions > 0" class="context-chip">
                  🧊 {{ step.fridgePortions }} geladeira
                </span>
                <span v-if="step.freezerPortions > 0" class="context-chip">
                  ❄️ {{ step.freezerPortions }} congelador
                </span>
              </div>
              <p class="kitchen-muted">{{ step.instruction }}</p>
            </div>
          </label>
        </li>
      </ol>
      <p v-else class="kitchen-muted">
        Adicione receitas ao cardápio na
        <NuxtLink to="/home" class="kitchen-back-link">Cozinha</NuxtLink>
        e clique em "Recalcular sequência do lote" para montar seu Dia de Cozinhar.
      </p>
    </div>

    <div class="profile-card">
      <div class="prep-head-row">
        <div>
          <h3>🔔 Lembretes de logística na véspera</h3>
          <p class="kitchen-muted">
            Descongelar marmitas, separar o que leva para fora de casa e comprar o que falta — sempre na
            noite anterior.
          </p>
        </div>
        <button
          type="button"
          class="kitchen-btn is-ghost is-sm"
          @click="showReminderForm = !showReminderForm"
        >
          {{ showReminderForm ? 'Fechar' : '+ Lembrete extra' }}
        </button>
      </div>

      <form v-if="showReminderForm" class="market-quick-form" @submit.prevent="submitReminder">
        <input
          v-model="newReminder.title"
          type="text"
          class="kitchen-input"
          placeholder="Ex.: Descongelar filé de tilápia"
          maxlength="120"
        />
        <input v-model="newReminder.remindDate" type="date" class="kitchen-input" />
        <button
          type="submit"
          class="kitchen-btn is-primary"
          :disabled="busy || !newReminder.title.trim() || !newReminder.remindDate"
        >
          Salvar lembrete
        </button>
      </form>

      <ul v-if="plan.reminders.length > 0" class="template-list">
        <li
          v-for="rem in plan.reminders"
          :key="rem.id"
          class="template-item"
          :class="{ 'is-checked': rem.status !== 'pending' }"
          :data-reminder-id="rem.id"
        >
          <div>
            <div class="slot-time-title">
              <span class="context-chip">{{ REMINDER_KIND_LABELS[rem.kind] }}</span>
              <span class="slot-time">
                {{ formatShortDate(rem.remindDate) }} às {{ formatMinuteOfDay(rem.remindMinute) }}
              </span>
              <strong>{{ rem.title }}</strong>
            </div>
            <span v-if="rem.detail">{{ rem.detail }}</span>
          </div>

          <div class="template-item-actions">
            <button
              type="button"
              class="kitchen-btn is-secondary is-xs"
              :disabled="busy"
              :data-reminder-done="rem.id"
              @click="emit('update-reminder', rem.id, rem.status === 'done' ? 'pending' : 'done')"
            >
              {{ rem.status === 'done' ? '↩️ Reabrir' : '✓ Feito' }}
            </button>
            <button
              v-if="rem.status === 'pending'"
              type="button"
              class="kitchen-btn is-ghost is-xs"
              :disabled="busy"
              @click="emit('update-reminder', rem.id, 'dismissed')"
            >
              Dispensar
            </button>
          </div>
        </li>
      </ul>
      <p v-else class="kitchen-muted">
        Nenhum lembrete na véspera ainda. Quando houver marmitas fora de casa, receitas congeladas ou
        itens faltando no Mercado, eles aparecem automaticamente aqui.
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { reactive, ref, watch } from 'vue';
import { formatMinuteOfDay, formatShortDate } from '~/features/home/kitchen.types';
import {
  PREP_PHASE_LABELS,
  REMINDER_KIND_LABELS,
  type BatchPrepPlan,
  type KitchenReminderStatus,
} from '../market.types';

const props = defineProps<{
  plan: BatchPrepPlan;
  busy: boolean;
}>();

const emit = defineEmits<{
  'generate-prep': [payload: Record<string, unknown>];
  'reserve-routine': [payload: Record<string, unknown>];
  'toggle-step': [stepId: string, done: boolean];
  'update-reminder': [reminderId: string, status: KitchenReminderStatus];
  'add-reminder': [payload: Record<string, unknown>];
}>();

const showReminderForm = ref(false);
const draft = reactive({
  prepDate: '',
  startTime: '15:00',
  durationMinutes: 90,
});

const newReminder = reactive({
  title: '',
  remindDate: '',
});

watch(
  () => props.plan,
  (p) => {
    draft.prepDate = p.prepDate;
    draft.startTime = formatMinuteOfDay(p.startMinute);
    draft.durationMinutes = p.durationMinutes;
    if (!newReminder.remindDate) newReminder.remindDate = p.prepDate;
  },
  { immediate: true },
);

function parseTimeToMinute(timeStr: string): number {
  const parts = timeStr.split(':').map(Number);
  const h = parts[0];
  const m = parts[1];
  if (h === undefined || m === undefined || !Number.isFinite(h) || !Number.isFinite(m)) {
    return 15 * 60;
  }
  return Math.max(0, Math.min(1439, h * 60 + m));
}

function handleGenerate() {
  emit('generate-prep', {
    prepDate: draft.prepDate,
    startMinute: parseTimeToMinute(draft.startTime),
  });
}

function handleReserve() {
  emit('reserve-routine', {
    prepDate: draft.prepDate,
    startMinute: parseTimeToMinute(draft.startTime),
    durationMinutes: draft.durationMinutes,
  });
}

function onStepChange(stepId: string, event: Event) {
  emit('toggle-step', stepId, (event.target as HTMLInputElement).checked);
}

function submitReminder() {
  if (!newReminder.title.trim() || !newReminder.remindDate) return;
  emit('add-reminder', {
    title: newReminder.title.trim(),
    remindDate: newReminder.remindDate,
    remindMinute: 20 * 60,
  });
  newReminder.title = '';
  showReminderForm.value = false;
}
</script>
