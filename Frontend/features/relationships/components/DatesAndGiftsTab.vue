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

    <!-- Datas importantes (Item 15) -->
    <article class="profile-card">
      <h3>📅 Datas importantes com avisos escalonados (Item 15)</h3>
      <form class="review-form" @submit.prevent="submitDate">
        <div class="editor-grid">
          <label>
            <span>Ocasião *</span>
            <input
              v-model="dateForm.title"
              type="text"
              class="kitchen-input"
              required
              data-input="date-title"
              placeholder="Ex.: Aniversário dela / Aniversário de namoro"
            />
          </label>
          <label>
            <span>Data *</span>
            <input
              v-model="dateForm.exactDate"
              type="date"
              class="kitchen-input"
              data-input="date-value"
              required
            />
          </label>
          <label>
            <span>Avisos (dias antes, separados por vírgula)</span>
            <input
              v-model="dateForm.leadDaysText"
              type="text"
              class="kitchen-input"
              placeholder="21, 7, 1"
            />
          </label>
        </div>
        <button
          type="submit"
          class="kitchen-btn is-secondary is-sm"
          :disabled="busy"
          data-action="add-date"
        >
          + Salvar data
        </button>
      </form>

      <ul v-if="dates.length > 0" class="peri-workout-list">
        <li v-for="d in dates" :key="d.id" class="peri-workout-item">
          <div>
            <strong>{{ d.title }}</strong> · {{ formatShortDate(d.schedule.nextOccurrence) }}
            <span class="kitchen-muted"> (em {{ d.schedule.daysUntil }} dias)</span>
            <p class="kitchen-muted">
              Avisos discretos:
              {{
                d.schedule.alertDates.map((a) => `${a.label} (${formatShortDate(a.date)})`).join(' · ')
              }}
            </p>
          </div>
          <button
            type="button"
            class="kitchen-btn is-ghost is-xs"
            :disabled="busy"
            @click="emit('delete-date', d.id)"
          >
            Remover
          </button>
        </li>
      </ul>
    </article>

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
          <label v-else>
            <span>Reserva / validade da experiência</span>
            <input
              v-model="giftForm.reservationInfo"
              type="text"
              class="kitchen-input"
              placeholder="Ex.: Voucher válido até dez/2026"
            />
          </label>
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
            </span>
            <p v-if="g.linkedNotePreview" class="kitchen-muted">Nota: "{{ g.linkedNotePreview }}"</p>
            <p v-if="g.kind === 'experience' && g.reservationInfo" class="kitchen-muted">
              Experiência: {{ g.reservationInfo }}
            </p>
            <p v-if="g.timeline.buyByDate" class="kitchen-muted">
              Plano: comprar até {{ formatShortDate(g.timeline.buyByDate) }}
              <template v-if="g.timeline.wrapByDate">
                · embrulhar {{ formatShortDate(g.timeline.wrapByDate) }}
              </template>
            </p>
            <p v-if="g.timeline.deliveryRiskWarning" class="slot-routine-hint">
              ⏰ {{ g.timeline.deliveryRiskWarning }}
            </p>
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
              type="button"
              class="kitchen-btn is-secondary is-xs"
              :disabled="busy"
              :data-mark-given="g.id"
              @click="markGiven(g.id)"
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
import { reactive } from 'vue';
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
  'delete-date': [id: string];
  'create-gift': [payload: Record<string, unknown>];
  'update-gift': [id: string, payload: Record<string, unknown>];
  'delete-gift': [id: string];
  'preview-treat': [];
}>();

const dateForm = reactive({ title: '', exactDate: '', leadDaysText: '21, 7, 1' });
const giftForm = reactive({
  title: '',
  origin: 'she_asked' as GiftOrigin,
  kind: 'item' as GiftKind,
  priceBrl: null as number | null,
  targetDate: '',
  deliveryLeadDays: 7,
  reservationInfo: '',
  linkedNoteId: '',
});

function submitDate() {
  if (!dateForm.title.trim() || !dateForm.exactDate) return;
  const leadDays = dateForm.leadDaysText
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n >= 0);
  emit('create-date', {
    personId: props.personId,
    title: dateForm.title.trim(),
    exactDate: dateForm.exactDate,
    recurringYearly: true,
    leadDays: leadDays.length ? leadDays : [21, 7, 1],
  });
  dateForm.title = '';
  dateForm.exactDate = '';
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
    targetDate: giftForm.targetDate || null,
    deliveryLeadDays: giftForm.kind === 'experience' ? 0 : giftForm.deliveryLeadDays,
    reservationInfo: giftForm.reservationInfo.trim(),
    linkedNoteId: linked?.id ?? null,
    linkedNotePreview: linked?.text.slice(0, 120) ?? '',
  });
  giftForm.title = '';
  giftForm.priceBrl = null;
  giftForm.targetDate = '';
  giftForm.reservationInfo = '';
  giftForm.linkedNoteId = '';
}

function markGiven(id: string) {
  emit('update-gift', id, { status: 'given' });
}
</script>
