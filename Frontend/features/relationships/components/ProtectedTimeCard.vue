<template>
  <div class="profile-form">
    <!-- Aviso antes de faltar tempo (Item 27 — fala apenas da agenda, nunca da relação) -->
    <article
      v-if="weekWarning?.shouldWarn"
      class="profile-card ethics-note-box"
      data-week-space-warning="true"
    >
      <h3>🗓️ Aviso antecipado de agenda (Item 27)</h3>
      <p>{{ weekWarning.message }}</p>
      <div v-if="weekWarning.suggestedSlots.length > 0" class="training-days-pills">
        <button
          v-for="slot in weekWarning.suggestedSlots"
          :key="`${slot.date}-${slot.startMinute}`"
          type="button"
          class="filter-pill"
          :disabled="busy"
          data-action="pick-suggested-slot"
          @click="applySuggestedSlot(slot.date, slot.startMinute)"
        >
          Reservar {{ formatShortDate(slot.date) }} às {{ formatMinuteOfDay(slot.startMinute) }} ({{
            slot.freeMinutes
          }}
          min livres)
        </button>
      </div>
    </article>

    <!-- Tempo Protegido (Itens 25–26 e 46) -->
    <article class="profile-card">
      <h3>🛡️ Tempo protegido (Itens 25–26)</h3>
      <p class="kitchen-muted">
        Encontros e rituais viram um bloco <strong>"Reservado"</strong> na Rotina Invisível (sem nome nem
        motivo). Durante a janela, com a ida e a volta, o
        <strong>Guardião cobre os sites e apps de distração</strong> e os avisos do app esperam.
      </p>

      <form class="review-form" @submit.prevent="submitBlock">
        <div class="editor-grid">
          <label>
            <span>Encontro ou ritual *</span>
            <input
              v-model="blockForm.title"
              type="text"
              class="kitchen-input"
              required
              data-input="protected-title"
              placeholder="Ex.: Jantar sem celular / Passeio de domingo"
            />
          </label>
          <label>
            <span>Data *</span>
            <input
              v-model="blockForm.date"
              type="date"
              class="kitchen-input"
              required
              data-input="protected-date"
            />
          </label>
          <label>
            <span>Horário de início</span>
            <input v-model="blockForm.startTime" type="time" class="kitchen-input" required />
          </label>
          <label>
            <span>Duração (min)</span>
            <input
              v-model.number="blockForm.durationMinutes"
              type="number"
              min="15"
              max="720"
              class="kitchen-input"
            />
          </label>
          <label>
            <span>Deslocamento só ida (min)</span>
            <input
              v-model.number="blockForm.travelMinutes"
              type="number"
              min="0"
              max="240"
              class="kitchen-input"
            />
          </label>
        </div>

        <label class="kitchen-checkbox">
          <input v-model="blockForm.isRitual" type="checkbox" data-toggle="protected-ritual" />
          <span>Ritual recorrente semanal (ex.: jantar sem celular, passeio de domingo)</span>
        </label>
        <div v-if="blockForm.isRitual" class="editor-grid" data-ritual-recurrence="true">
          <label>
            <span>Dia da semana do ritual</span>
            <select v-model.number="blockForm.recurrenceWeeklyDay" class="kitchen-select">
              <option v-for="(label, idx) in WEEKDAY_LABELS" :key="idx" :value="idx">
                {{ label }}
              </option>
            </select>
          </label>
          <label>
            <span>Semanas para reservar agora (1–26)</span>
            <input
              v-model.number="blockForm.repeatWeeks"
              type="number"
              min="1"
              max="26"
              class="kitchen-input"
              data-input="ritual-repeat-weeks"
            />
          </label>
        </div>
        <label class="kitchen-checkbox">
          <input v-model="blockForm.silenceGuardian" type="checkbox" />
          <span>Guardião cobre as distrações durante esta janela</span>
        </label>
        <label class="kitchen-checkbox">
          <input v-model="blockForm.muteWorkNotices" type="checkbox" />
          <span>Avisos do app esperam esta janela acabar</span>
        </label>
        <label class="kitchen-checkbox">
          <input v-model="blockForm.needsReservation" type="checkbox" />
          <span>Lembrar de fazer reserva antes</span>
        </label>
        <label v-if="blockForm.needsReservation">
          <span>Lembrar quantos dias antes</span>
          <input
            v-model.number="blockForm.reservationLeadDays"
            type="number"
            min="0"
            max="60"
            class="kitchen-input"
            data-input="reservation-lead"
          />
        </label>

        <button
          type="submit"
          class="kitchen-btn is-primary is-sm"
          :disabled="busy || !blockForm.title.trim() || !blockForm.date"
          data-action="add-protected-block"
        >
          + Proteger horário como "Reservado"
        </button>
      </form>

      <ul v-if="blocks.length > 0" class="peri-workout-list" data-protected-blocks="true">
        <li v-for="b in blocks" :key="b.id" class="peri-workout-item">
          <div>
            <strong>{{ b.isRitual ? '🕯️ Ritual · ' : '🌙 ' }}{{ b.title }}</strong>
            <p class="kitchen-muted">
              {{ formatShortDate(b.date) }} às {{ formatMinuteOfDay(b.startMinute) }} ({{
                b.durationMinutes
              }}
              min)
              <template v-if="b.travelMinutes > 0"> · +{{ b.travelMinutes * 2 }} min trajeto</template>
              <template v-if="b.recurrenceWeeklyDay !== null">
                · toda(o) {{ WEEKDAY_LABELS[b.recurrenceWeeklyDay] }}
              </template>
              <template v-if="b.routineCommitmentId"> · 📅 "Reservado" na agenda</template>
              <template v-if="b.silenceGuardian"> · 🛡️ Guardião cobrindo distrações</template>
              <template v-if="b.muteWorkNotices"> · 🔕 Avisos esperam</template>
            </p>
            <p v-if="b.needsReservation" class="slot-routine-hint">
              {{
                b.reservationDone
                  ? '✅ Reserva confirmada'
                  : `📌 Reserva pendente (lembro ${b.reservationLeadDays ?? 2} dias antes)`
              }}
            </p>
          </div>
          <div class="slot-quick-actions">
            <button
              v-if="b.needsReservation && !b.reservationDone"
              type="button"
              class="kitchen-btn is-secondary is-xs"
              :disabled="busy"
              @click="emit('update-block', b.id, { reservationDone: true })"
            >
              Reserva feita
            </button>
            <button
              v-if="b.status === 'scheduled'"
              type="button"
              class="kitchen-btn is-secondary is-xs"
              :disabled="busy"
              @click="emit('update-block', b.id, { status: 'completed' })"
            >
              Concluído
            </button>
            <button
              type="button"
              class="kitchen-btn is-ghost is-xs"
              :disabled="busy"
              @click="emit('delete-block', b.id)"
            >
              Remover
            </button>
          </div>
        </li>
      </ul>
    </article>
  </div>
</template>

<script setup lang="ts">
import { reactive, watch } from 'vue';
import { todayKey } from '~/composables/utils/dayKeys';
import { formatShortDate } from '~/features/home/kitchen.types';
import {
  formatMinuteOfDay,
  parseTimeToMinute,
  type DateIdeaView,
  type NextWeekSpaceWarning,
  type ProtectedBlockView,
} from '../dates-time.types';
import { useAfterSave } from '../composables/useAfterSave';

const props = defineProps<{
  personId: string;
  blocks: ProtectedBlockView[];
  weekWarning: NextWeekSpaceWarning | null;
  prefillIdea: DateIdeaView | null;
  busy: boolean;
}>();

const emit = defineEmits<{
  'create-block': [payload: Record<string, unknown>];
  'update-block': [id: string, payload: Record<string, unknown>];
  'delete-block': [id: string];
  'clear-prefill': [];
}>();

const WEEKDAY_LABELS = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
] as const;

function weekdayOfIso(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return new Date().getDay();
  return new Date(y, m - 1, d).getDay();
}

const afterSave = useAfterSave();
const blockForm = reactive({
  title: '',
  date: todayKey(),
  startTime: '19:30',
  durationMinutes: 120,
  travelMinutes: 0,
  isRitual: false,
  recurrenceWeeklyDay: new Date().getDay(),
  repeatWeeks: 4,
  silenceGuardian: true,
  muteWorkNotices: true,
  needsReservation: false,
  reservationLeadDays: 2,
  dateIdeaId: null as string | null,
});

watch(
  () => blockForm.date,
  (date) => {
    if (date) blockForm.recurrenceWeeklyDay = weekdayOfIso(date);
  },
);

watch(
  () => props.prefillIdea,
  (idea) => {
    if (!idea) return;
    blockForm.title = idea.title;
    blockForm.durationMinutes = idea.durationMinutes;
    blockForm.travelMinutes = idea.travelMinutes;
    blockForm.needsReservation = idea.needsReservation;
    blockForm.reservationLeadDays = idea.reservationLeadDays ?? 2;
    blockForm.dateIdeaId = idea.id;
  },
);

function applySuggestedSlot(date: string, startMinute: number) {
  blockForm.date = date;
  blockForm.startTime = formatMinuteOfDay(startMinute);
  if (!blockForm.title.trim()) blockForm.title = 'Tempo reservado juntos';
}

function submitBlock() {
  if (!blockForm.title.trim() || !blockForm.date) return;
  emit('create-block', {
    personId: props.personId,
    title: blockForm.title.trim(),
    date: blockForm.date,
    startMinute: parseTimeToMinute(blockForm.startTime),
    durationMinutes: blockForm.durationMinutes,
    travelMinutes: blockForm.travelMinutes,
    isRitual: blockForm.isRitual,
    recurrenceWeeklyDay: blockForm.isRitual ? blockForm.recurrenceWeeklyDay : null,
    repeatWeeks: blockForm.isRitual ? Math.max(1, Math.min(26, blockForm.repeatWeeks || 1)) : 1,
    silenceGuardian: blockForm.silenceGuardian,
    muteWorkNotices: blockForm.muteWorkNotices,
    needsReservation: blockForm.needsReservation,
    ...(blockForm.needsReservation
      ? { reservationLeadDays: Math.max(0, Math.min(60, blockForm.reservationLeadDays || 0)) }
      : {}),
    dateIdeaId: blockForm.dateIdeaId,
  });
  afterSave(() => {
    blockForm.title = '';
    blockForm.travelMinutes = 0;
    blockForm.isRitual = false;
    blockForm.needsReservation = false;
    blockForm.dateIdeaId = null;
    emit('clear-prefill');
  });
}
</script>
