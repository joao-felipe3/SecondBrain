<template>
  <section class="profile-form" aria-label="Datas importantes e banco de presentes">
    <!-- Mimo fora de data (Item 21) -->
    <article v-if="offDateTreat?.enabled" class="profile-card" data-off-date-card="true">
      <div class="cycle-impact-head">
        <h3>🌼 Mimo fora de data (opcional)</h3>
        <button
          type="button"
          class="kitchen-btn is-ghost is-xs"
          :disabled="busy"
          data-action="preview-treat"
          @click="emit('preview-treat')"
        >
          Ver uma ideia das notas
        </button>
      </div>
      <p v-if="offDateTreat.suggestion" class="slot-active-meal">
        {{ offDateTreat.suggestion.title }}
      </p>
      <p class="kitchen-muted">
        {{
          offDateTreat.suggestion
            ? offDateTreat.suggestion.hint
            : 'Sugestão ocasional sem frequência fixa e sem contador de dias. Pode desligar em Privacidade.'
        }}
      </p>
    </article>

    <ImportantDatesCard
      :person-id="personId"
      :dates="dates"
      :busy="busy"
      @create-date="(p) => emit('create-date', p)"
      @update-date="(id, p) => emit('update-date', id, p)"
      @delete-date="(id) => emit('delete-date', id)"
    />

    <!-- Banco de presentes (Itens 16–20) -->
    <article class="profile-card">
      <h3>🎁 Banco de presentes ("Ela pediu" sempre no topo)</h3>
      <form class="review-form" @submit.prevent="submitGift">
        <div class="editor-grid">
          <label>
            <span>Ideia de presente *</span>
            <input
              v-model="giftForm.title"
              type="text"
              class="kitchen-input"
              required
              data-input="gift-title"
              placeholder="Ex.: Livro edição especial / Jantar na cafeteria"
            />
          </label>
          <label>
            <span>Origem</span>
            <select v-model="giftForm.origin" class="kitchen-select" data-select="gift-origin">
              <option value="she_asked">⭐ Ela pediu (prioridade máxima)</option>
              <option value="my_idea">Ideia minha</option>
            </select>
          </label>
          <label>
            <span>Tipo</span>
            <select v-model="giftForm.kind" class="kitchen-select" data-select="gift-kind">
              <option value="item">Presente físico</option>
              <option value="experience">Presente-experiência</option>
            </select>
          </label>
          <label>
            <span>Preço estimado (R$)</span>
            <input
              v-model.number="giftForm.priceBrl"
              type="number"
              min="0"
              step="1"
              class="kitchen-input"
            />
          </label>
          <label>
            <span>Orçamento máximo (R$, opcional)</span>
            <input
              v-model.number="giftForm.budgetBrl"
              type="number"
              min="0"
              step="1"
              class="kitchen-input"
              data-input="gift-budget"
            />
          </label>
          <label>
            <span>Link (opcional)</span>
            <input
              v-model="giftForm.url"
              type="url"
              class="kitchen-input"
              data-input="gift-url"
              placeholder="https://..."
            />
          </label>
          <label>
            <span>Data-alvo (opcional)</span>
            <input v-model="giftForm.targetDate" type="date" class="kitchen-input" />
          </label>
          <label v-if="giftForm.kind === 'item'">
            <span>Prazo de entrega (dias)</span>
            <input
              v-model.number="giftForm.deliveryLeadDays"
              type="number"
              min="0"
              max="90"
              class="kitchen-input"
            />
          </label>
          <template v-else>
            <label>
              <span>Data da experiência (opcional)</span>
              <input
                v-model="giftForm.experienceDate"
                type="date"
                class="kitchen-input"
                data-input="gift-experience-date"
              />
            </label>
            <label>
              <span>Validade do voucher (opcional)</span>
              <input
                v-model="giftForm.validUntil"
                type="date"
                class="kitchen-input"
                data-input="gift-valid-until"
              />
            </label>
            <label>
              <span>Reserva / detalhes da experiência</span>
              <input
                v-model="giftForm.reservationInfo"
                type="text"
                class="kitchen-input"
                placeholder="Ex.: Mesa para 2 às 20h"
              />
            </label>
          </template>
          <label v-if="notes.length > 0">
            <span>Ligar à nota de origem (opcional)</span>
            <select v-model="giftForm.linkedNoteId" class="kitchen-select">
              <option value="">Nenhuma</option>
              <option v-for="n in notes.slice(0, 15)" :key="n.id" :value="n.id">
                {{ n.text.slice(0, 60) }}
              </option>
            </select>
          </label>
        </div>
        <button
          type="submit"
          class="kitchen-btn is-primary is-sm"
          :disabled="busy"
          data-action="add-gift"
        >
          + Adicionar presente
        </button>
      </form>

      <ul v-if="ideas.length > 0" class="peri-workout-list" data-gift-ideas="true">
        <li v-for="g in ideas" :key="g.id" class="peri-workout-item">
          <div>
            <strong>{{ GIFT_ORIGIN_LABELS[g.origin] }} · {{ g.title }}</strong>
            <span class="kitchen-muted">
              · {{ GIFT_KIND_LABELS[g.kind] }} · {{ GIFT_STATUS_LABELS[g.status] }}
              <template v-if="g.priceBrl !== null"> · R$ {{ g.priceBrl }}</template>
              <template v-if="g.budgetBrl !== null"> · teto R$ {{ g.budgetBrl }}</template>
              <template v-if="safeHref(g.url)">
                ·
                <a :href="safeHref(g.url)!" target="_blank" rel="noopener noreferrer">Abrir link</a>
              </template>
            </span>
            <p v-if="g.linkedNotePreview" class="kitchen-muted">Nota: "{{ g.linkedNotePreview }}"</p>
            <p
              v-if="g.kind === 'experience' && (g.reservationInfo || g.experienceDate || g.validUntil)"
              class="kitchen-muted"
            >
              Experiência:
              <template v-if="g.experienceDate"> {{ formatShortDate(g.experienceDate) }}</template>
              <template v-if="g.validUntil"> · válido até {{ formatShortDate(g.validUntil) }}</template>
              <template v-if="g.reservationInfo"> · {{ g.reservationInfo }}</template>
            </p>
            <p v-if="g.timeline.buyByDate" class="kitchen-muted">
              Plano: comprar até {{ formatShortDate(g.timeline.buyByDate) }}
              <template v-if="g.timeline.wrapByDate">
                · embrulhar {{ formatShortDate(g.timeline.wrapByDate) }}
              </template>
              <template v-if="g.timeline.deliverByDate">
                · entregar {{ formatShortDate(g.timeline.deliverByDate) }}
              </template>
            </p>
            <p v-if="g.timeline.deliveryRiskWarning" class="slot-routine-hint">
              ⏰ {{ g.timeline.deliveryRiskWarning }}
            </p>
            <form
              v-if="givingGiftId === g.id"
              class="review-form"
              style="margin-top: 0.45rem"
              @submit.prevent="confirmGiven(g.id)"
            >
              <input
                v-model="reactionDraft"
                type="text"
                class="kitchen-input"
                maxlength="400"
                :data-reaction-input="g.id"
                placeholder="Como foi a reação? (opcional — fica no histórico)"
              />
              <div class="slot-quick-actions">
                <button
                  type="submit"
                  class="kitchen-btn is-primary is-xs"
                  :disabled="busy"
                  :data-confirm-given="g.id"
                >
                  Confirmar entrega
                </button>
                <button type="button" class="kitchen-btn is-ghost is-xs" @click="givingGiftId = null">
                  Cancelar
                </button>
              </div>
            </form>
          </div>
          <div class="slot-quick-actions">
            <button
              v-if="g.status === 'idea' || g.status === 'planned'"
              type="button"
              class="kitchen-btn is-secondary is-xs"
              :disabled="busy"
              @click="emit('update-gift', g.id, { status: 'bought' })"
            >
              Comprei
            </button>
            <button
              v-if="g.status === 'bought'"
              type="button"
              class="kitchen-btn is-secondary is-xs"
              :disabled="busy"
              :data-mark-wrapped="g.id"
              @click="emit('update-gift', g.id, { status: 'wrapped' })"
            >
              Embrulhei
            </button>
            <button
              v-if="givingGiftId !== g.id"
              type="button"
              class="kitchen-btn is-secondary is-xs"
              :disabled="busy"
              :data-mark-given="g.id"
              @click="openGivenPrompt(g.id)"
            >
              Entreguei
            </button>
            <button
              type="button"
              class="kitchen-btn is-ghost is-xs"
              :disabled="busy"
              @click="emit('delete-gift', g.id)"
            >
              Remover
            </button>
          </div>
        </li>
      </ul>

      <div v-if="history.length > 0" class="review-history" data-gift-history="true">
        <h4>📜 Histórico do que já foi dado (para não repetir — Item 20)</h4>
        <ul class="peri-workout-list">
          <li v-for="h in history" :key="h.id" class="peri-workout-item">
            <div>
              <strong>{{ h.title }}</strong>
              <span v-if="h.givenAt" class="kitchen-muted"> · {{ formatShortDate(h.givenAt) }}</span>
              <p v-if="h.reactionNote" class="kitchen-muted">Reação: {{ h.reactionNote }}</p>
            </div>
          </li>
        </ul>
      </div>
    </article>
  </section>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue';
import { formatShortDate } from '~/features/home/kitchen.types';
import {
  GIFT_KIND_LABELS,
  GIFT_ORIGIN_LABELS,
  GIFT_STATUS_LABELS,
  type GiftKind,
  type GiftOrigin,
  type GiftView,
  type ImportantDateView,
  type OffDateTreatSuggestion,
} from '../care-gifts.types';
import type { RelationshipNoteItem } from '../relationships.types';
import { useAfterSave } from '../composables/useAfterSave';
import ImportantDatesCard from './ImportantDatesCard.vue';

const props = defineProps<{
  personId: string;
  dates: ImportantDateView[];
  ideas: GiftView[];
  history: GiftView[];
  offDateTreat: OffDateTreatSuggestion | null;
  notes: RelationshipNoteItem[];
  busy: boolean;
}>();

const emit = defineEmits<{
  'create-date': [payload: Record<string, unknown>];
  'update-date': [id: string, payload: Record<string, unknown>];
  'delete-date': [id: string];
  'create-gift': [payload: Record<string, unknown>];
  'update-gift': [id: string, payload: Record<string, unknown>];
  'delete-gift': [id: string];
  'preview-treat': [];
}>();

const afterSave = useAfterSave();
const givingGiftId = ref<string | null>(null);
const reactionDraft = ref('');

/** O que se apaga ao guardar; tipo, origem e prazo ficam para o próximo. */
const EMPTY_GIFT = {
  title: '',
  priceBrl: null as number | null,
  budgetBrl: null as number | null,
  url: '',
  targetDate: '',
  experienceDate: '',
  validUntil: '',
  reservationInfo: '',
  linkedNoteId: '',
};
const giftForm = reactive({
  ...EMPTY_GIFT,
  origin: 'she_asked' as GiftOrigin,
  kind: 'item' as GiftKind,
  deliveryLeadDays: 7,
});

function safeHref(raw?: string | null): string | null {
  if (!raw?.trim()) return null;
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

function submitGift() {
  if (!giftForm.title.trim()) return;
  const linked = props.notes.find((n) => n.id === giftForm.linkedNoteId);
  emit('create-gift', {
    personId: props.personId,
    title: giftForm.title.trim(),
    origin: giftForm.origin,
    kind: giftForm.kind,
    priceBrl:
      typeof giftForm.priceBrl === 'number' && Number.isFinite(giftForm.priceBrl)
        ? giftForm.priceBrl
        : null,
    budgetBrl:
      typeof giftForm.budgetBrl === 'number' && Number.isFinite(giftForm.budgetBrl)
        ? giftForm.budgetBrl
        : null,
    url: giftForm.url.trim(),
    targetDate: giftForm.targetDate || null,
    deliveryLeadDays: giftForm.kind === 'experience' ? 0 : giftForm.deliveryLeadDays,
    experienceDate: giftForm.kind === 'experience' ? giftForm.experienceDate || null : null,
    validUntil: giftForm.kind === 'experience' ? giftForm.validUntil || null : null,
    reservationInfo: giftForm.reservationInfo.trim(),
    linkedNoteId: linked?.id ?? null,
    linkedNotePreview: linked?.text.slice(0, 120) ?? '',
  });
  afterSave(() => {
    Object.assign(giftForm, EMPTY_GIFT);
  });
}

function openGivenPrompt(id: string) {
  givingGiftId.value = id;
  reactionDraft.value = '';
}

function confirmGiven(id: string) {
  emit('update-gift', id, {
    status: 'given',
    ...(reactionDraft.value.trim() ? { reactionNote: reactionDraft.value.trim() } : {}),
  });
  afterSave(() => {
    givingGiftId.value = null;
    reactionDraft.value = '';
  });
}
</script>
