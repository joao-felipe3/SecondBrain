<template>
  <article class="profile-card">
    <h3>🤝 Combinados ({{ agreements.length }})</h3>
    <p class="kitchen-muted">
      O que os dois acertaram, com data opcional para rever. A revisão pergunta apenas se
      <strong>funciona</strong>, <strong>precisa mudar</strong> ou
      <strong>não faz mais sentido</strong> — nunca conta falhas.
    </p>

    <form class="review-form" @submit.prevent="submitAgreement">
      <div class="editor-grid">
        <label>
          <span>O que combinamos *</span>
          <input
            v-model="form.title"
            type="text"
            class="kitchen-input"
            required
            data-input="agreement-title"
            placeholder="Ex.: Jantar de sexta sem celular na mesa"
          />
        </label>
        <label>
          <span>Data para rever (opcional)</span>
          <input v-model="form.reviewDate" type="date" class="kitchen-input" />
        </label>
        <label>
          <span>Detalhes (opcional)</span>
          <input v-model="form.details" type="text" class="kitchen-input" />
        </label>
      </div>
      <button
        type="submit"
        class="kitchen-btn is-secondary is-sm"
        :disabled="busy || !form.title.trim()"
        data-action="add-agreement"
      >
        + Registrar combinado
      </button>
    </form>

    <ul v-if="agreements.length > 0" class="peri-workout-list" data-agreements-list="true">
      <li v-for="a in agreements" :key="a.id" class="peri-workout-item">
        <div>
          <strong>{{ a.title }}</strong>
          <span class="kitchen-muted">
            · {{ AGREEMENT_STATUS_LABELS[a.status] }}
            <template v-if="a.reviewDate"> · rever em {{ formatShortDate(a.reviewDate) }}</template>
          </span>
          <p v-if="a.details" class="kitchen-muted">{{ a.details }}</p>
          <p v-if="a.dueForReview" class="slot-routine-hint">
            🔄 Chegou a data de rever este combinado: ainda funciona para os dois?
          </p>
          <label v-if="a.dueForReview" class="kitchen-muted">
            <span>Rever de novo em (opcional): </span>
            <input
              v-model="nextReview[a.id]"
              type="date"
              class="kitchen-input"
              :data-next-review="a.id"
            />
          </label>
        </div>
        <div class="slot-quick-actions">
          <button
            type="button"
            class="kitchen-btn is-secondary is-xs"
            :disabled="busy"
            :data-review-works="a.id"
            @click="review(a.id, 'works')"
          >
            Funciona
          </button>
          <button
            type="button"
            class="kitchen-btn is-secondary is-xs"
            :disabled="busy"
            :data-review-change="a.id"
            @click="review(a.id, 'needs_change')"
          >
            Precisa mudar
          </button>
          <button
            type="button"
            class="kitchen-btn is-ghost is-xs"
            :disabled="busy"
            :data-review-retire="a.id"
            @click="review(a.id, 'retired')"
          >
            Não faz mais sentido
          </button>
          <button
            type="button"
            class="kitchen-btn is-ghost is-xs"
            :disabled="busy"
            @click="emit('delete-agreement', a.id)"
          >
            Remover
          </button>
        </div>
      </li>
    </ul>
  </article>
</template>

<script setup lang="ts">
import { reactive } from 'vue';
import { formatShortDate } from '~/features/home/kitchen.types';
import {
  AGREEMENT_STATUS_LABELS,
  type AgreementReviewOutcome,
  type AgreementView,
} from '../journal.types';
import { useAfterSave } from '../composables/useAfterSave';

const props = defineProps<{
  personId: string;
  agreements: AgreementView[];
  busy: boolean;
}>();

const emit = defineEmits<{
  'create-agreement': [payload: Record<string, unknown>];
  'review-agreement': [
    id: string,
    payload: { outcome: AgreementReviewOutcome; nextReviewDate?: string },
  ];
  'delete-agreement': [id: string];
}>();

const afterSave = useAfterSave();
const form = reactive({ title: '', details: '', reviewDate: '' });
const nextReview = reactive<Record<string, string>>({});

function review(id: string, outcome: AgreementReviewOutcome) {
  const next = outcome === 'retired' ? '' : nextReview[id];
  emit('review-agreement', id, { outcome, ...(next ? { nextReviewDate: next } : {}) });
  afterSave(() => {
    nextReview[id] = '';
  });
}

function submitAgreement() {
  if (!form.title.trim()) return;
  emit('create-agreement', {
    personId: props.personId,
    title: form.title.trim(),
    details: form.details.trim(),
    reviewDate: form.reviewDate || null,
  });
  afterSave(() => {
    form.title = '';
    form.details = '';
    form.reviewDate = '';
  });
}
</script>
