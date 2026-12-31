<template>
  <section class="profile-form" aria-label="Pesquisa sob pedido com prévia mínima e limites da IA">
    <article class="profile-card">
      <h3>🔎 Pesquisa sob pedido (Itens 36–39)</h3>
      <p class="kitchen-muted">
        A IA só procura e organiza quando você pede — <strong>nunca</strong> julga brigas, avalia a
        relação ou redige mensagens/cartas/desculpas. Antes de enviar qualquer coisa, você revisa e edita
        a <strong>prévia mínima</strong> (sem nome, contato, saúde, brigas ou "Meu lado"). Tudo funciona
        também com a IA desligada.
      </p>

      <p v-if="researchAiEnabled === false" class="slot-routine-hint" data-ai-off-banner="true">
        🔒 Pesquisa web com IA está desligada (ajuste em Privacidade) — a busca usará apenas suas notas e
        ideias locais.
      </p>

      <form class="review-form" @submit.prevent="submitPreview">
        <div class="editor-grid">
          <label>
            <span>O que pesquisar</span>
            <select v-model="form.kind" class="kitchen-select" data-select="research-kind">
              <option value="gift">Presente</option>
              <option value="date">Encontro</option>
              <option value="itinerary">Roteiro curto</option>
            </select>
          </label>
          <label>
            <span>Critérios ou ideia *</span>
            <input
              v-model="form.queryText"
              type="text"
              class="kitchen-input"
              required
              data-input="research-query"
              placeholder="Ex.: gosta de peônias, café especial, sábado à tarde"
            />
          </label>
          <label>
            <span>Orçamento máximo (R$, opcional)</span>
            <input v-model.number="form.maxBudgetBrl" type="number" min="0" class="kitchen-input" />
          </label>
          <label>
            <span>Quando / cidade (opcional)</span>
            <input
              v-model="form.whenHint"
              type="text"
              class="kitchen-input"
              placeholder="Ex.: sábado à tarde, centro"
            />
          </label>
          <label v-if="notes.length > 0">
            <span>Ligar a uma nota (opcional)</span>
            <select v-model="form.linkedNoteId" class="kitchen-select">
              <option value="">Nenhuma</option>
              <option v-for="n in notes.slice(0, 15)" :key="n.id" :value="n.id">
                {{ n.text.slice(0, 60) }}
              </option>
            </select>
          </label>
        </div>
        <button
          type="submit"
          class="kitchen-btn is-secondary is-sm"
          :disabled="busy || !form.queryText.trim()"
          data-action="preview-research"
        >
          1. Montar prévia mínima (sem enviar ainda)
        </button>
      </form>
    </article>

    <!-- Recusa determinística sem IA (Item 39) -->
    <article
      v-if="activeRefusal"
      class="profile-card ethics-note-box"
      role="alert"
      data-ai-refusal="true"
    >
      <h3>🧭 Isso fica fora da IA — perguntas prontas para pensar</h3>
      <p>{{ activeRefusal.reason }}</p>
      <ul class="peri-workout-list">
        <li v-for="q in activeRefusal.reflectionQuestions" :key="q" class="peri-workout-item">
          <span>{{ q }}</span>
        </li>
      </ul>
    </article>

    <!-- Prévia mínima editável + confirmação explícita (Item 37) -->
    <article v-if="preview && !preview.blocked" class="profile-card" data-research-preview="true">
      <h3>👁️ 2. Revise o texto exato que será consultado (Item 37)</h3>
      <p v-if="preview.removedItems.length > 0" class="slot-routine-hint">
        🛡️ Removido automaticamente da prévia: {{ preview.removedItems.join(', ') }}.
      </p>
      <form class="review-form" @submit.prevent="submitExecute">
        <label>
          <span>Texto mínimo editável (sem nome, contato, saúde ou brigas)</span>
          <textarea
            v-model="editablePreview"
            rows="2"
            class="kitchen-input"
            required
            data-input="research-approved-text"
          />
        </label>
        <label class="kitchen-checkbox">
          <input v-model="confirmed" type="checkbox" data-toggle="confirm-preview" />
          <span>Confirmo que este texto contém apenas o mínimo para a busca</span>
        </label>
        <button
          type="submit"
          class="kitchen-btn is-primary is-sm"
          :disabled="busy || !confirmed || !editablePreview.trim()"
          data-action="execute-research"
        >
          Pesquisar sob pedido
        </button>
      </form>
    </article>

    <!-- Resultados sempre marcados como sugestão (Itens 36 e 38) -->
    <article v-if="result && !result.blocked" class="profile-card" data-research-results="true">
      <h3>📋 Opções sugeridas ({{ result.options.length }})</h3>
      <p class="kitchen-muted">
        Consulta em {{ result.consultedAt }} ·
        <strong>{{ result.aiUsed ? 'Pesquisa web sob pedido' : 'Modo local (IA desligada)' }}</strong>
        · {{ result.notice }}
      </p>
      <ul v-if="result.options.length > 0" class="peri-workout-list">
        <li v-for="(opt, idx) in result.options" :key="idx" class="peri-workout-item">
          <div>
            <strong>🏷️ Sugestão · {{ opt.title }}</strong>
            <p class="slot-active-meal">{{ opt.summary }}</p>
            <p class="kitchen-muted">
              {{ opt.linkedNoteReason }} · consultado em {{ opt.consultedAt }}
              <template v-if="opt.url">
                · <a :href="opt.url" target="_blank" rel="noopener noreferrer">Abrir link</a>
              </template>
            </p>
          </div>
          <div class="slot-quick-actions">
            <button
              type="button"
              class="kitchen-btn is-secondary is-xs"
              :disabled="busy"
              @click="emit('save-as-gift', opt)"
            >
              Salvar como presente
            </button>
            <button
              type="button"
              class="kitchen-btn is-secondary is-xs"
              :disabled="busy"
              @click="emit('save-as-date', opt)"
            >
              Salvar como encontro
            </button>
          </div>
        </li>
      </ul>
      <p v-else class="kitchen-muted">Nenhuma opção encontrada para estes critérios.</p>
    </article>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import type {
  RelationshipNoteItem,
  ResearchExecutionResult,
  ResearchKind,
  ResearchOptionItem,
  ResearchPreviewResult,
} from '../relationships.types';

const props = defineProps<{
  personId: string;
  notes: RelationshipNoteItem[];
  preview: ResearchPreviewResult | null;
  result: ResearchExecutionResult | null;
  researchAiEnabled?: boolean;
  busy: boolean;
}>();

const emit = defineEmits<{
  'preview-research': [
    payload: {
      personId: string;
      kind: ResearchKind;
      queryText: string;
      linkedNoteId?: string | null;
      maxBudgetBrl?: number | null;
      whenHint?: string;
    },
  ];
  'execute-research': [
    payload: {
      personId: string;
      kind: ResearchKind;
      approvedPreviewText: string;
      previewConfirmed: boolean;
      linkedNoteId?: string | null;
    },
  ];
  'save-as-gift': [option: ResearchOptionItem];
  'save-as-date': [option: ResearchOptionItem];
}>();

const form = reactive({
  kind: 'gift' as ResearchKind,
  queryText: '',
  maxBudgetBrl: null as number | null,
  whenHint: '',
  linkedNoteId: '',
});

const editablePreview = ref('');
const confirmed = ref(false);

watch(
  () => props.preview,
  (p) => {
    editablePreview.value = p?.previewText ?? '';
    confirmed.value = false;
  },
);

const activeRefusal = computed(() => props.result?.refusal ?? props.preview?.refusal ?? null);

function submitPreview() {
  if (!form.queryText.trim()) return;
  emit('preview-research', {
    personId: props.personId,
    kind: form.kind,
    queryText: form.queryText.trim(),
    linkedNoteId: form.linkedNoteId || null,
    maxBudgetBrl:
      typeof form.maxBudgetBrl === 'number' && Number.isFinite(form.maxBudgetBrl)
        ? form.maxBudgetBrl
        : null,
    whenHint: form.whenHint.trim() || undefined,
  });
}

function submitExecute() {
  if (!confirmed.value || !editablePreview.value.trim()) return;
  emit('execute-research', {
    personId: props.personId,
    kind: form.kind,
    approvedPreviewText: editablePreview.value.trim(),
    previewConfirmed: true,
    linkedNoteId: props.preview?.linkedNoteId ?? null,
  });
}
</script>
