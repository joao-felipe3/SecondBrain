<template>
  <section class="profile-form" aria-label="Cuidado no dia a dia: ajuda discreta e gratidão específica">
    <!-- Ajuda discreta (Item 13) -->
    <article class="profile-card">
      <h3>🤲 Ajuda discreta (Item 13)</h3>
      <p class="kitchen-muted">
        Antes de um período pesado dela: <strong>o que você pode tirar do caminho dela?</strong> Não
        decide por ela nem esconde algo importante. Na agenda aparece apenas como <em>"Reservado"</em>.
      </p>

      <div v-if="pastHelpfulIdeas.length > 0" class="training-days-block">
        <span>Ideias já usadas que funcionaram:</span>
        <div class="training-days-pills">
          <button
            v-for="idea in pastHelpfulIdeas"
            :key="idea"
            type="button"
            class="filter-pill"
            @click="helpForm.title = idea"
          >
            {{ idea }}
          </button>
        </div>
      </div>

      <form class="review-form" @submit.prevent="submitHelp">
        <div class="editor-grid">
          <label>
            <span>O que tirar do caminho dela *</span>
            <input
              v-model="helpForm.title"
              type="text"
              class="kitchen-input"
              required
              data-input="help-title"
              placeholder="Ex.: Resolver compras do mercado e deixar jantar encaminhado"
            />
          </label>
          <label>
            <span>Contexto / período pesado (opcional)</span>
            <input
              v-model="helpForm.heavyPeriodLabel"
              type="text"
              class="kitchen-input"
              placeholder="Ex.: Semana de provas ou plantões"
            />
          </label>
          <label>
            <span>Data para fazer (opcional)</span>
            <input v-model="helpForm.scheduledDate" type="date" class="kitchen-input" />
          </label>
          <label>
            <span>Começa às</span>
            <input
              v-model="helpForm.startTime"
              type="time"
              class="kitchen-input"
              data-input="help-start"
            />
          </label>
          <label>
            <span>Duração (min)</span>
            <input
              v-model.number="helpForm.durationMinutes"
              type="number"
              min="10"
              max="240"
              class="kitchen-input"
            />
          </label>
        </div>

        <label class="kitchen-checkbox">
          <input v-model="helpForm.reserveInRoutine" type="checkbox" data-toggle="help-reserve" />
          <span>Reservar bloco na agenda (aparece somente como <strong>"Reservado"</strong>)</span>
        </label>

        <button
          type="submit"
          class="kitchen-btn is-primary is-sm"
          :disabled="busy || !helpForm.title.trim()"
          data-action="add-help"
        >
          + Planejar ajuda discreta
        </button>
      </form>

      <ul v-if="helpItems.length > 0" class="peri-workout-list">
        <li v-for="item in helpItems" :key="item.id" class="peri-workout-item">
          <div>
            <strong>{{ item.title }}</strong>
            <p class="kitchen-muted">
              <template v-if="item.heavyPeriodLabel">{{ item.heavyPeriodLabel }} · </template>
              <template v-if="item.scheduledDate"
                >{{ formatShortDate(item.scheduledDate) }} às {{ formatMinuteOfDay(item.startMinute) }} ·
              </template>
              <template v-if="item.routineCommitmentId">📅 Bloco "Reservado" na agenda · </template>
              <template v-if="item.helped">{{ HELP_OUTCOME_LABELS[item.helped] }}</template>
            </p>
            <p v-if="askIfHelped(item)" class="slot-routine-hint" :data-ask-helped="item.id">
              💬 E aí, isso ajudou?
            </p>
          </div>
          <div class="slot-quick-actions">
            <button
              v-if="!item.helped"
              type="button"
              class="kitchen-btn is-secondary is-xs"
              :disabled="busy"
              :data-help-yes="item.id"
              @click="emit('update-care', item.id, { helped: 'yes', status: 'done' })"
            >
              Ajudou!
            </button>
            <button
              v-if="!item.helped"
              type="button"
              class="kitchen-btn is-ghost is-xs"
              :disabled="busy"
              @click="emit('update-care', item.id, { helped: 'partial', status: 'done' })"
            >
              Parcial
            </button>
            <button
              v-if="!item.helped"
              type="button"
              class="kitchen-btn is-ghost is-xs"
              :disabled="busy"
              :data-help-no="item.id"
              @click="emit('update-care', item.id, { helped: 'no', status: 'done' })"
            >
              Não ajudou
            </button>
            <button
              type="button"
              class="kitchen-btn is-ghost is-xs"
              :disabled="busy"
              @click="emit('delete-care', item.id)"
            >
              Remover
            </button>
          </div>
        </li>
      </ul>
    </article>

    <!-- Gratidão específica (Item 14) -->
    <article class="profile-card">
      <h3>💛 Gratidão específica (Item 14)</h3>
      <p class="kitchen-muted">
        Anote algo concreto que ela fez por você ou por vocês. O app nunca sugere frase pronta — só ajuda
        a lembrar de agradecer com suas próprias palavras.
      </p>

      <form class="review-form" @submit.prevent="submitGratitude">
        <div class="editor-grid">
          <label>
            <span>O que ela fez? *</span>
            <input
              v-model="gratitudeText"
              type="text"
              class="kitchen-input"
              required
              data-input="gratitude-text"
              placeholder="Ex.: Passou café cedo antes da minha reunião importante"
            />
          </label>
        </div>
        <button
          type="submit"
          class="kitchen-btn is-secondary is-sm"
          :disabled="busy || !gratitudeText.trim()"
          data-action="add-gratitude"
        >
          + Anotar gratidão
        </button>
      </form>

      <ul v-if="gratitudeItems.length > 0" class="peri-workout-list">
        <li v-for="g in gratitudeItems" :key="g.id" class="peri-workout-item">
          <div>
            <strong>{{ g.title }}</strong>
            <p class="kitchen-muted">
              {{ g.thanked ? '✅ Já agradeci' : '💬 Ainda não agradeci' }}
            </p>
          </div>
          <div class="slot-quick-actions">
            <button
              type="button"
              class="kitchen-btn is-secondary is-xs"
              :disabled="busy"
              :data-toggle-thanked="g.id"
              @click="emit('update-care', g.id, { thanked: !g.thanked })"
            >
              {{ g.thanked ? 'Desmarcar' : 'Já agradeci' }}
            </button>
            <button
              type="button"
              class="kitchen-btn is-ghost is-xs"
              :disabled="busy"
              @click="emit('delete-care', g.id)"
            >
              Remover
            </button>
          </div>
        </li>
      </ul>
    </article>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { todayKey } from '~/composables/utils/dayKeys';
import { formatShortDate } from '~/features/home/kitchen.types';
import { HELP_OUTCOME_LABELS, type CareItemView } from '../care-gifts.types';
import { useAfterSave } from '../composables/useAfterSave';
import { formatMinuteOfDay, parseTimeToMinute } from '../dates-time.types';

const props = defineProps<{
  personId: string;
  items: CareItemView[];
  pastHelpfulIdeas: string[];
  busy: boolean;
}>();

const emit = defineEmits<{
  'create-care': [payload: Record<string, unknown>];
  'update-care': [id: string, payload: Record<string, unknown>];
  'delete-care': [id: string];
}>();

const helpForm = reactive({
  title: '',
  heavyPeriodLabel: '',
  scheduledDate: '',
  startTime: '18:00',
  durationMinutes: 45,
  reserveInRoutine: false,
});
const gratitudeText = ref('');
const afterSave = useAfterSave();

const helpItems = computed(() => props.items.filter((i) => i.kind === 'discreet_help'));
const gratitudeItems = computed(() => props.items.filter((i) => i.kind === 'gratitude'));

/** Do dia marcado em diante, até a pessoa responder. */
const askIfHelped = (item: CareItemView): boolean =>
  !item.helped && item.scheduledDate !== null && item.scheduledDate <= todayKey();

function submitHelp() {
  if (!helpForm.title.trim()) return;
  emit('create-care', {
    personId: props.personId,
    kind: 'discreet_help',
    title: helpForm.title.trim(),
    heavyPeriodLabel: helpForm.heavyPeriodLabel.trim(),
    scheduledDate: helpForm.scheduledDate || null,
    startMinute: parseTimeToMinute(helpForm.startTime),
    durationMinutes: helpForm.durationMinutes,
    reserveInRoutine: helpForm.reserveInRoutine,
  });
  afterSave(() => {
    helpForm.title = '';
    helpForm.heavyPeriodLabel = '';
    helpForm.scheduledDate = '';
    helpForm.reserveInRoutine = false;
  });
}

function submitGratitude() {
  if (!gratitudeText.value.trim()) return;
  emit('create-care', {
    personId: props.personId,
    kind: 'gratitude',
    title: gratitudeText.value.trim(),
  });
  afterSave(() => {
    gratitudeText.value = '';
  });
}
</script>
