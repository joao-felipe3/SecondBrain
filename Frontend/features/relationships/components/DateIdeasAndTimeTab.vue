<template>
  <section class="profile-form" aria-label="Banco de encontros e tempo protegido">
    <ProtectedTimeCard
      :person-id="personId"
      :blocks="blocks"
      :week-warning="weekWarning"
      :prefill-idea="prefillIdea"
      :busy="busy"
      @create-block="(p) => emit('create-block', p)"
      @update-block="(id, p) => emit('update-block', id, p)"
      @delete-block="(id) => emit('delete-block', id)"
      @clear-prefill="prefillIdea = null"
    />

    <!-- Sugestão pelo dia, orçamento e Energia (Item 24) -->
    <article class="profile-card">
      <h3>🧭 O que cabe hoje? (Agenda + Orçamento + Energia)</h3>
      <p class="kitchen-muted">
        Cruza o seu banco de encontros com o tempo livre do dia (já somando deslocamento), orçamento,
        clima e sua Energia atual (Fase 14).
      </p>

      <form class="review-form" @submit.prevent="requestSuggestions">
        <div class="editor-grid">
          <label>
            <span>Dia</span>
            <input v-model="suggestForm.date" type="date" class="kitchen-input" />
          </label>
          <label>
            <span>Orçamento máximo (R$, opcional)</span>
            <input
              v-model.number="suggestForm.maxBudgetBrl"
              type="number"
              min="0"
              step="10"
              class="kitchen-input"
              data-input="suggest-budget"
            />
          </label>
          <label>
            <span>Clima</span>
            <select v-model="suggestForm.weather" class="kitchen-select">
              <option v-for="(label, key) in DATE_WEATHER_LABELS" :key="key" :value="key">
                {{ label }}
              </option>
            </select>
          </label>
        </div>
        <label class="kitchen-checkbox">
          <input v-model="suggestForm.onlyNewTogether" type="checkbox" data-toggle="suggest-new-only" />
          <span>Apenas <strong>"Algo novo juntos"</strong> (que nunca fizemos)</span>
        </label>
        <button
          type="submit"
          class="kitchen-btn is-secondary is-sm"
          :disabled="busy"
          data-action="fetch-suggestions"
        >
          Ver o que cabe neste dia
        </button>
      </form>

      <div v-if="suggestions" class="cycle-sync-block" data-date-suggestions="true">
        <p class="kitchen-muted">
          Energia atual: <strong>{{ suggestions.context.energyScore }}/100</strong> ({{
            DATE_ENERGY_LABELS[suggestions.context.energyLevel]
          }})
          <template v-if="suggestions.context.availableMinutes !== null">
            · Melhor janela livre: <strong>{{ suggestions.context.availableMinutes }} min</strong>
          </template>
        </p>
        <ul v-if="suggestions.suggestions.length > 0" class="peri-workout-list">
          <li v-for="s in suggestions.suggestions" :key="s.idea.id" class="peri-workout-item">
            <div>
              <strong>{{ s.idea.title }}</strong>
              <span class="kitchen-muted">
                · {{ s.totalMinutesWithTravel }} min total · {{ s.reasons.join(' · ') }}
              </span>
              <p v-if="s.reservationReminder" class="slot-routine-hint">
                📌 {{ s.reservationReminder }}
              </p>
              <p v-if="s.travelReminder" class="kitchen-muted">🚗 {{ s.travelReminder }}</p>
            </div>
            <button type="button" class="kitchen-btn is-secondary is-xs" @click="prefillIdea = s.idea">
              Agendar
            </button>
          </li>
        </ul>
        <p v-else class="kitchen-muted">
          Nenhuma ideia do banco cabe exatamente nestes filtros hoje — tente ajustar orçamento/clima ou
          adicionar uma ideia mais leve.
        </p>
      </div>
    </article>

    <!-- Banco de encontros + Filtro "Algo novo juntos" (Itens 22–23) -->
    <article class="profile-card">
      <div class="cycle-impact-head">
        <h3>✨ Banco de encontros ({{ filteredIdeas.length }})</h3>
        <label class="kitchen-checkbox">
          <input v-model="filterNewOnly" type="checkbox" data-toggle="filter-new-together" />
          <span>✨ Algo novo juntos</span>
        </label>
      </div>

      <form class="review-form" @submit.prevent="submitIdea">
        <div class="editor-grid">
          <label>
            <span>Ideia de encontro *</span>
            <input
              v-model="ideaForm.title"
              type="text"
              class="kitchen-input"
              required
              data-input="date-idea-title"
              placeholder="Ex.: Piquenique no jardim botânico / Aula de cerâmica"
            />
          </label>
          <label>
            <span>Custo</span>
            <select v-model="ideaForm.costLevel" class="kitchen-select">
              <option v-for="(label, key) in DATE_COST_LABELS" :key="key" :value="key">
                {{ label }}
              </option>
            </select>
          </label>
          <label>
            <span>Valor estimado (R$)</span>
            <input
              v-model.number="ideaForm.estimatedCostBrl"
              type="number"
              min="0"
              class="kitchen-input"
            />
          </label>
          <label>
            <span>Duração (min)</span>
            <input
              v-model.number="ideaForm.durationMinutes"
              type="number"
              min="15"
              max="720"
              class="kitchen-input"
            />
          </label>
          <label>
            <span>Deslocamento só ida (min)</span>
            <input
              v-model.number="ideaForm.travelMinutes"
              type="number"
              min="0"
              max="240"
              class="kitchen-input"
            />
          </label>
          <label>
            <span>Clima</span>
            <select v-model="ideaForm.weather" class="kitchen-select">
              <option v-for="(label, key) in DATE_WEATHER_LABELS" :key="key" :value="key">
                {{ label }}
              </option>
            </select>
          </label>
          <label>
            <span>Energia necessária</span>
            <select
              v-model="ideaForm.energyRequired"
              class="kitchen-select"
              data-select="date-idea-energy"
            >
              <option v-for="(label, key) in DATE_ENERGY_LABELS" :key="key" :value="key">
                {{ label }}
              </option>
            </select>
          </label>
          <label>
            <span>Reserva (info opcional)</span>
            <input
              v-model="ideaForm.reservationInfo"
              type="text"
              class="kitchen-input"
              placeholder="Ex.: Reservar mesa até quinta"
            />
          </label>
        </div>

        <label class="kitchen-checkbox">
          <input v-model="ideaForm.needsReservation" type="checkbox" data-toggle="date-idea-reserve" />
          <span>Precisa de reserva prévia</span>
        </label>
        <label v-if="ideaForm.needsReservation">
          <span>Reservar quantos dias antes</span>
          <input
            v-model.number="ideaForm.reservationLeadDays"
            type="number"
            min="0"
            max="60"
            class="kitchen-input"
            data-input="date-idea-reservation-lead"
          />
        </label>

        <button
          type="submit"
          class="kitchen-btn is-primary is-sm"
          :disabled="busy || !ideaForm.title.trim()"
          data-action="add-date-idea"
        >
          + Guardar encontro no banco
        </button>
      </form>

      <ul v-if="filteredIdeas.length > 0" class="peri-workout-list" data-date-ideas-list="true">
        <li v-for="idea in filteredIdeas" :key="idea.id" class="peri-workout-item">
          <div>
            <strong>{{ idea.title }}</strong>
            <span class="kitchen-muted">
              · {{ DATE_COST_LABELS[idea.costLevel] }} · {{ idea.durationMinutes }} min ·
              {{ DATE_WEATHER_LABELS[idea.weather] }} · {{ DATE_ENERGY_LABELS[idea.energyRequired] }}
              <template v-if="idea.tried"> · ✅ Já fizemos</template>
              <template v-else> · ✨ Novo juntos</template>
              <template v-if="idea.wantToRepeat"> · 🔁 Quero repetir</template>
            </span>
          </div>
          <div class="slot-quick-actions">
            <button
              type="button"
              class="kitchen-btn is-secondary is-xs"
              :disabled="busy"
              @click="emit('update-idea', idea.id, { tried: !idea.tried })"
            >
              {{ idea.tried ? 'Marcar novo' : 'Já fizemos' }}
            </button>
            <button
              type="button"
              class="kitchen-btn is-secondary is-xs"
              :disabled="busy"
              @click="emit('update-idea', idea.id, { wantToRepeat: !idea.wantToRepeat })"
            >
              {{ idea.wantToRepeat ? 'Tirar repetir' : 'Quero repetir' }}
            </button>
            <button type="button" class="kitchen-btn is-secondary is-xs" @click="prefillIdea = idea">
              Agendar
            </button>
            <button
              type="button"
              class="kitchen-btn is-ghost is-xs"
              :disabled="busy"
              @click="emit('delete-idea', idea.id)"
            >
              Remover
            </button>
          </div>
        </li>
      </ul>
      <p v-else class="kitchen-muted">Nenhum encontro encontrado neste filtro.</p>
    </article>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { todayKey } from '~/composables/utils/dayKeys';
import { useAfterSave } from '../composables/useAfterSave';
import {
  DATE_COST_LABELS,
  DATE_ENERGY_LABELS,
  DATE_WEATHER_LABELS,
  type DateCostLevel,
  type DateEnergyRequired,
  type DateIdeaView,
  type DateSuggestionsResponse,
  type DateWeatherFit,
  type NextWeekSpaceWarning,
  type ProtectedBlockView,
} from '../dates-time.types';
import ProtectedTimeCard from './ProtectedTimeCard.vue';

const props = defineProps<{
  personId: string;
  ideas: DateIdeaView[];
  suggestions: DateSuggestionsResponse | null;
  blocks: ProtectedBlockView[];
  weekWarning: NextWeekSpaceWarning | null;
  busy: boolean;
}>();

const emit = defineEmits<{
  'create-idea': [payload: Record<string, unknown>];
  'update-idea': [id: string, payload: Record<string, unknown>];
  'delete-idea': [id: string];
  'fetch-suggestions': [
    params: {
      personId: string;
      date?: string;
      maxBudgetBrl?: number | null;
      weather?: DateWeatherFit;
      onlyNewTogether?: boolean;
    },
  ];
  'create-block': [payload: Record<string, unknown>];
  'update-block': [id: string, payload: Record<string, unknown>];
  'delete-block': [id: string];
}>();

const filterNewOnly = ref(false);
const prefillIdea = ref<DateIdeaView | null>(null);

const suggestForm = reactive({
  date: todayKey(),
  maxBudgetBrl: null as number | null,
  weather: 'any' as DateWeatherFit,
  onlyNewTogether: false,
});

const afterSave = useAfterSave();
const ideaForm = reactive({
  title: '',
  costLevel: 'low' as DateCostLevel,
  estimatedCostBrl: null as number | null,
  durationMinutes: 120,
  travelMinutes: 20,
  weather: 'any' as DateWeatherFit,
  energyRequired: 'medium' as DateEnergyRequired,
  needsReservation: false,
  reservationLeadDays: 2,
  reservationInfo: '',
});

const filteredIdeas = computed(() =>
  filterNewOnly.value ? props.ideas.filter((i) => !i.tried) : props.ideas,
);

function requestSuggestions() {
  emit('fetch-suggestions', {
    personId: props.personId,
    date: suggestForm.date || undefined,
    maxBudgetBrl:
      typeof suggestForm.maxBudgetBrl === 'number' && Number.isFinite(suggestForm.maxBudgetBrl)
        ? suggestForm.maxBudgetBrl
        : null,
    weather: suggestForm.weather,
    onlyNewTogether: suggestForm.onlyNewTogether,
  });
}

function submitIdea() {
  if (!ideaForm.title.trim()) return;
  emit('create-idea', {
    personId: props.personId,
    title: ideaForm.title.trim(),
    costLevel: ideaForm.costLevel,
    estimatedCostBrl:
      typeof ideaForm.estimatedCostBrl === 'number' && Number.isFinite(ideaForm.estimatedCostBrl)
        ? ideaForm.estimatedCostBrl
        : null,
    durationMinutes: ideaForm.durationMinutes,
    travelMinutes: ideaForm.travelMinutes,
    weather: ideaForm.weather,
    energyRequired: ideaForm.energyRequired,
    needsReservation: ideaForm.needsReservation,
    ...(ideaForm.needsReservation
      ? { reservationLeadDays: Math.max(0, Math.min(60, ideaForm.reservationLeadDays || 0)) }
      : {}),
    reservationInfo: ideaForm.reservationInfo.trim(),
  });
  afterSave(() => {
    ideaForm.title = '';
    ideaForm.estimatedCostBrl = null;
    ideaForm.needsReservation = false;
    ideaForm.reservationInfo = '';
  });
}
</script>
