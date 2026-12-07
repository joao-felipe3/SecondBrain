<template>
  <v-dialog :model-value="modelValue" max-width="680" scrollable @update:model-value="close">
    <v-card v-if="modelValue" class="review-card">
      <v-card-title class="review-title">🧭 Revisar o plano</v-card-title>
      <v-card-text class="review-body">
        <div v-if="loading" class="review-loading" data-testid="review-loading">
          <v-progress-circular indeterminate color="#8a5a2b" />
          <p>{{ loadingText }}</p>
        </div>

        <template v-else-if="!review">
          <p class="review-note">
            A IA compara o plano com o que você já fez, o seu ritmo e os resultados que você registrou, e
            propõe poucas mudanças. Nada muda até você aceitar.
          </p>
          <p class="review-note">
            "Pesquisar o melhor método" busca na web como especialistas recomendam alcançar esse objetivo
            e compara com o seu plano (1 por dia).
          </p>
          <p v-if="message" class="review-message" role="alert">{{ message }}</p>
        </template>

        <template v-else>
          <section v-if="review.method" class="review-method" data-testid="review-method">
            <h4>🌐 O que a pesquisa na web diz</h4>
            <p>{{ review.method }}</p>
            <ul v-if="sources.length" class="review-sources">
              <li v-for="source in sources" :key="source.url">
                <a :href="source.url" target="_blank" rel="noopener noreferrer">{{ source.title }}</a>
              </li>
            </ul>
          </section>
          <p v-if="review.summary" class="review-summary" data-testid="review-summary">
            {{ review.summary }}
          </p>
          <p v-if="!review.diffs.length" class="review-note" data-testid="review-empty">
            Nenhuma mudança é necessária agora.
          </p>

          <ul class="diff-list">
            <li
              v-for="diff in review.diffs"
              :key="diff.id"
              :class="['diff-card', `is-${choices[diff.id] ?? 'pending'}`]"
              data-testid="diff-card"
            >
              <span class="diff-action">{{ ACTION_LABEL[diff.action] }}</span>
              <strong class="diff-title">{{ diffTitle(diff) }}</strong>
              <p class="diff-reason">{{ diff.reason }}</p>
              <p class="diff-evidence">📊 {{ diff.evidence }}</p>
              <div class="diff-buttons">
                <button
                  type="button"
                  data-testid="diff-accept"
                  :aria-pressed="choices[diff.id] === 'accept'"
                  :class="{ on: choices[diff.id] === 'accept' }"
                  @click="choose(diff.id, 'accept')"
                >
                  Aceitar
                </button>
                <button
                  type="button"
                  data-testid="diff-reject"
                  :aria-pressed="choices[diff.id] === 'reject'"
                  :class="{ on: choices[diff.id] === 'reject' }"
                  @click="choose(diff.id, 'reject')"
                >
                  Recusar
                </button>
              </div>
            </li>
          </ul>
          <p v-if="message" class="review-message" role="alert">{{ message }}</p>
        </template>
      </v-card-text>

      <v-card-actions class="review-actions">
        <v-spacer />
        <v-btn variant="text" @click="close">Fechar</v-btn>
        <v-btn
          v-if="!review"
          variant="text"
          data-testid="review-research"
          :disabled="loading"
          @click="research"
        >
          🌐 Pesquisar o melhor método
        </v-btn>
        <v-btn
          v-if="!review"
          variant="flat"
          class="guild-btn guild-btn--gold"
          data-testid="review-start"
          :disabled="loading"
          @click="analyze"
        >
          Analisar o plano
        </v-btn>
        <v-btn
          v-else-if="review.diffs.length"
          variant="flat"
          class="guild-btn guild-btn--gold"
          data-testid="review-apply"
          :disabled="loading || decided === 0"
          @click="apply"
        >
          Aplicar decisões ({{ decided }})
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useApi } from '~/composables/api';
import { notify } from '~/composables/ui/useNotice';
import {
  ACTION_LABEL,
  diffTitle,
  splitChoices,
  type Choice,
  type PlanReviewDecisionResult,
  safeSources,
  type PlanReviewView,
} from '~/features/projects/composables/usePlanReview';
import { touchProjectData } from '~/features/projects/composables/useStudySession';

const props = defineProps<{ projectId: string; modelValue: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [open: boolean] }>();

const review = ref<PlanReviewView | null>(null);
const choices = ref<Record<string, Choice>>({});
const loading = ref(false);
const loadingText = ref('');
const message = ref('');

const base = () => `/projects/${props.projectId}/plan-review`;
const sources = computed(() => safeSources(review.value?.sources));
const decided = computed(() => {
  const { accepted, rejected } = splitChoices(choices.value);
  return accepted.length + rejected.length;
});

function choose(id: string, choice: Exclude<Choice, undefined>) {
  // clicar de novo na mesma escolha desfaz
  choices.value = { ...choices.value, [id]: choices.value[id] === choice ? undefined : choice };
}

/** Ao abrir, retoma a revisão que ficou com mudanças pendentes. */
async function resume() {
  loading.value = true;
  loadingText.value = 'Procurando uma revisão em andamento...';
  try {
    const { data } = await useApi(base()).get<PlanReviewView | null>();
    review.value = data && Array.isArray(data.diffs) ? data : null;
    choices.value = {};
  } finally {
    loading.value = false;
  }
}

async function analyze() {
  message.value = '';
  loading.value = true;
  loadingText.value = 'Analisando o plano, o ritmo e os resultados...';
  try {
    const { data, error } = await useApi(base()).post<PlanReviewView>();
    if (error || !data) {
      message.value = error?.serverMessage ?? 'Não foi possível revisar o plano agora.';
      return;
    }
    review.value = data;
    choices.value = {};
  } finally {
    loading.value = false;
  }
}

async function research() {
  message.value = '';
  loading.value = true;
  loadingText.value = 'Pesquisando na web e comparando com o seu plano... (pode levar um minuto)';
  try {
    const { data, error } = await useApi(
      `/projects/${props.projectId}/method-research`,
    ).post<PlanReviewView>();
    if (error || !data) {
      message.value = error?.serverMessage ?? 'Não foi possível pesquisar o método agora.';
      return;
    }
    review.value = data;
    choices.value = {};
  } finally {
    loading.value = false;
  }
}

async function apply() {
  if (!review.value) return;
  message.value = '';
  loading.value = true;
  loadingText.value = 'Aplicando as decisões...';
  try {
    const { data, error } = await useApi(
      `${base()}/${review.value._id}/decide`,
    ).post<PlanReviewDecisionResult>(splitChoices(choices.value));
    if (error || !data) {
      message.value = error?.serverMessage ?? 'Não foi possível aplicar as decisões agora.';
      return;
    }
    const parts = [`${data.applied.length} aplicada(s)`];
    if (data.skipped.length) parts.push(`${data.skipped.length} não cabia(m) mais no plano`);
    notify(`Plano revisado: ${parts.join(', ')}.`, 'success');
    if (data.applied.length) touchProjectData();
    const left = data.review.diffs.some((d) => d.decision === 'pending');
    review.value = left ? data.review : null;
    choices.value = {};
    if (!left) close();
  } finally {
    loading.value = false;
  }
}

function close() {
  emit('update:modelValue', false);
}

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return;
    message.value = '';
    resume();
  },
  { immediate: true },
);
</script>

<style scoped>
.review-card {
  background: hsl(38, 45%, 92%);
  color: #3d2814;
}
.review-title {
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.1rem;
  color: #5a3416;
}
.review-body {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.review-loading {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.6rem;
  padding: 1rem 0;
}
.review-note,
.review-summary {
  margin: 0;
  font-size: 0.88rem;
  line-height: 1.45;
}
.review-summary {
  padding: 0.5rem 0.7rem;
  border-left: 4px solid #8a5a2b;
  background: rgba(255, 255, 255, 0.55);
  border-radius: 4px;
}
.review-message {
  margin: 0;
  color: #9a2a1a;
  font-size: 0.85rem;
}
.review-method {
  padding: 0.6rem 0.8rem;
  border: 1px dashed rgba(110, 70, 30, 0.5);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.5);
}
.review-method h4 {
  margin: 0 0 0.3rem;
  font-size: 0.88rem;
}
.review-method p {
  margin: 0;
  font-size: 0.84rem;
  line-height: 1.45;
  white-space: pre-line;
}
.review-sources {
  margin: 0.5rem 0 0;
  padding-left: 1.1rem;
  font-size: 0.8rem;
}
.diff-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}
.diff-card {
  padding: 0.6rem 0.8rem;
  border: 1px solid rgba(110, 70, 30, 0.35);
  border-radius: 8px;
  background: #fffaf0;
}
.diff-card.is-accept {
  border-color: #1f8a4c;
  background: #f0faf3;
}
.diff-card.is-reject {
  border-color: #9a2a1a;
  background: #fbf0ee;
  opacity: 0.8;
}
.diff-action {
  display: inline-block;
  margin-right: 0.4rem;
  padding: 0 0.4rem;
  font-size: 0.7rem;
  text-transform: uppercase;
  border-radius: 4px;
  background: #ede0c8;
  color: #5a3416;
}
.diff-title {
  font-size: 0.92rem;
}
.diff-reason,
.diff-evidence {
  margin: 0.3rem 0 0;
  font-size: 0.82rem;
  line-height: 1.4;
}
.diff-evidence {
  color: #6b4f3a;
}
.diff-buttons {
  display: flex;
  gap: 0.5rem;
  margin-top: 0.5rem;
}
.diff-buttons button {
  padding: 0.15rem 0.8rem;
  border: 1px solid rgba(110, 70, 30, 0.5);
  border-radius: 999px;
  background: transparent;
  font: inherit;
  font-size: 0.8rem;
  cursor: pointer;
}
.diff-buttons button.on {
  background: #5a3416;
  color: #fffaf0;
}
</style>
