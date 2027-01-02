<!-- Os cartões da trilha no celular: a revisão de hoje, um cartão por vez, e o baralho inteiro. -->
<template>
  <PhoneAcademyPage title="Cartões" :sub="sub" art="scrolls" @close="$emit('close')">
    <PhoneAcademySeg v-model="view" label="Modo dos cartões" :options="views" />

    <p v-if="error" class="lf-notice is-error" role="alert">{{ error }}</p>
    <p v-if="notice && view === 'deck'" class="lf-notice" role="status">{{ notice }}</p>

    <p v-if="loadingCards && !cards.length" class="lf-small lf-center" role="status">
      Abrindo o baralho…
    </p>

    <template v-else-if="view === 'review'">
      <div v-if="!currentCard" class="lf-blank">
        <PhoneAcademyMedal name="owl" />
        <p v-if="cards.length">
          <strong>Nada para revisar agora</strong>
          <template v-if="nextDueHint">O próximo cartão volta {{ nextDueHint }}.</template>
        </p>
        <p v-else>
          <strong>O baralho está vazio</strong>
          Gere cartões de um módulo ou escreva o primeiro, na parte do baralho.
        </p>
      </div>

      <template v-else>
        <div class="pips" role="status" :aria-label="`Restam ${sessionCards.length} cartões`">
          <span aria-hidden="true">Restam {{ sessionCards.length }}</span>
          <template v-if="total <= 12">
            <i
              v-for="n in total"
              :key="n"
              :class="{ 'is-done': n <= done, 'is-now': n === done + 1 }"
              aria-hidden="true"
            />
          </template>
          <i v-else class="is-bar" aria-hidden="true">
            <b :style="{ width: `${(done / total) * 100}%` }" />
          </i>
        </div>

        <div class="stack">
          <div :key="`${currentCard.id}-${revealed}`" class="card" :class="{ 'is-turned': revealed }">
            <PhoneAcademyMedal v-if="!revealed" name="owl" class="card-medal" />
            <h3>{{ revealed ? 'Resposta' : 'Pergunta' }}</h3>
            <p v-if="revealed" class="card-again">{{ currentCard.front }}</p>
            <span class="card-line" aria-hidden="true" />
            <p class="card-text">{{ revealed ? currentCard.back : currentCard.front }}</p>
            <p class="lf-small">{{ cardFoot }}</p>
            <AcademyCardOrigin v-if="revealed" :note-id="currentCard.noteId" />
          </div>
        </div>
      </template>
    </template>

    <PhoneAcademyDeck
      v-else
      :track="track"
      :cards="cards"
      :stats="stats"
      :module-id="moduleId"
      @filter="moduleId = $event"
      @edit="openForm"
    />

    <template v-if="view === 'deck' || currentCard || !cards.length" #foot>
      <div v-if="view === 'deck' || !currentCard" class="lf-row">
        <button
          v-if="track.modules.length"
          type="button"
          class="lf-go"
          :disabled="generatingCards"
          @click="openGenerator"
        >
          {{ generatingCards ? 'Gerando…' : 'Gerar cartões' }}
        </button>
        <button
          type="button"
          class="lf-plain"
          :class="{ 'is-wide': !track.modules.length }"
          @click="openForm(null)"
        >
          + Cartão
        </button>
      </div>
      <button v-else-if="!revealed" type="button" class="lf-go" @click="revealed = true">
        Mostrar resposta
      </button>
      <template v-else>
        <p class="lf-small lf-center">Você lembrou? Cada botão diz quando ele volta.</p>
        <div class="grades" role="group" aria-label="Avaliar a lembrança">
          <button
            v-for="grade in REVIEW_GRADES"
            :key="grade"
            type="button"
            :class="`is-${grade}`"
            :disabled="reviewing"
            @click="rate(grade)"
          >
            {{ REVIEW_GRADE_LABELS[grade] }}
            <small>{{ formatReviewInterval(currentCard!.preview[grade]) }}</small>
          </button>
        </div>
      </template>
    </template>

    <PhoneAcademyBottom
      v-if="generatorOpen"
      title="Gerar cartões"
      close-text="Cancelar"
      @close="generatorOpen = false"
    >
      <PhoneAcademyModuleStep
        :modules="track.modules"
        :selected-id="sourceModuleId"
        @select="sourceModuleId = $event"
      />
      <PhoneAcademyCount
        v-model="count"
        label="Quantos cartões"
        :min="CARD_BATCH.min"
        :max="CARD_BATCH.max"
      />
      <button type="button" class="lf-go" @click="runGenerator">Gerar</button>
    </PhoneAcademyBottom>

    <PhoneAcademyBottom
      v-if="formOpen"
      :title="editing ? 'Editar o cartão' : 'Novo cartão'"
      close-text="Cancelar"
      @close="formOpen = false"
    >
      <form class="card-form" @submit.prevent="saveForm">
        <label class="lf-field">
          Pergunta
          <textarea v-model="draft.front" class="lf-input is-low" required maxlength="300" />
        </label>
        <label class="lf-field">
          Resposta
          <textarea v-model="draft.back" class="lf-input" required maxlength="800" />
        </label>
        <AcademyCardOrigin v-if="editing" :note-id="editing.noteId" />
        <div v-if="!editing && track.modules.length" class="lf-pick">
          <label>
            <span class="lf-small">Guardar em</span>
            <strong>{{ moduleName(draft.moduleId, 'Geral da trilha') }}</strong>
            <span aria-hidden="true">▾</span>
            <select v-model="draft.moduleId" aria-label="Módulo do cartão">
              <option value="">Geral da trilha</option>
              <option v-for="(mod, i) in track.modules" :key="mod.id" :value="mod.id">
                {{ i + 1 }}. {{ mod.title }}
              </option>
            </select>
          </label>
        </div>
        <div class="lf-row">
          <button
            type="submit"
            class="lf-go"
            :disabled="savingCard || !draft.front.trim() || !draft.back.trim()"
          >
            Salvar
          </button>
          <button
            v-if="editing"
            type="button"
            class="lf-plain is-danger"
            :disabled="savingCard"
            @click="removeEditing"
          >
            Excluir
          </button>
        </div>
      </form>
    </PhoneAcademyBottom>
  </PhoneAcademyPage>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { askConfirm } from '~/composables/ui/useConfirm';
import { currentModuleIndex, type StudyTrack } from '../academy.types';
import {
  REVIEW_GRADES,
  REVIEW_GRADE_LABELS,
  formatLastReview,
  formatReviewInterval,
  type Flashcard,
} from '../academy-practice.types';
import { CARD_BATCH, useFlashcardDesk, useReviewSession } from '../composables/useAcademyDesks';
import AcademyCardOrigin from './AcademyCardOrigin.vue';
import PhoneAcademyBottom from './PhoneAcademyBottom.vue';
import PhoneAcademyCount from './PhoneAcademyCount.vue';
import PhoneAcademyDeck from './PhoneAcademyDeck.vue';
import PhoneAcademyMedal from './PhoneAcademyMedal.vue';
import PhoneAcademyModuleStep from './PhoneAcademyModuleStep.vue';
import PhoneAcademyPage from './PhoneAcademyPage.vue';
import PhoneAcademySeg from './PhoneAcademySeg.vue';

const props = defineProps<{ track: StudyTrack }>();
const emit = defineEmits<{ close: []; 'practice-changed': [] }>();

const {
  cards,
  queue,
  stats,
  loadingCards,
  generatingCards,
  reviewing,
  savingCard,
  notice,
  error,
  review,
  generate,
  create,
  update,
  discard,
} = useFlashcardDesk(
  () => props.track,
  () => emit('practice-changed'),
);

const view = ref<'review' | 'deck'>('review');
const views = computed(() => [
  { id: 'review' as const, label: 'Revisar', count: stats.value.due },
  { id: 'deck' as const, label: 'Baralho', count: stats.value.total },
]);
const sub = computed(() => {
  const { due, total } = stats.value;
  if (due) return `${due} para revisar hoje`;
  return total ? 'Tudo em dia' : props.track.title;
});

const moduleName = (id: string | null, none: string) => {
  const index = props.track.modules.findIndex((mod) => mod.id === id);
  return index < 0 ? none : `${index + 1}. ${props.track.modules[index]!.title}`;
};

// ---------- a revisão ----------
const { sessionCards, revealed, done, currentCard, nextDueHint, rate } = useReviewSession(
  () => queue.value,
  () => cards.value,
  () => reviewing.value,
  (cardId, grade) => void review(cardId, grade),
);
const total = computed(() => done.value + sessionCards.value.length);
const cardFoot = computed(() => {
  const card = currentCard.value!;
  const index = props.track.modules.findIndex((mod) => mod.id === card.moduleId);
  const where = index < 0 ? 'Geral da trilha' : `Módulo ${index + 1}`;
  return `${where} · ${formatLastReview(card.srs.lastReviewedAt)}`;
});

// ---------- o baralho ----------
const moduleId = ref('');
const nowId = () => props.track.modules[currentModuleIndex(props.track.modules)]?.id;
const hereId = () => moduleId.value || nowId() || props.track.modules[0]?.id || '';

const generatorOpen = ref(false);
const sourceModuleId = ref('');
const count = ref<number>(CARD_BATCH.usual);
function openGenerator() {
  sourceModuleId.value = hereId();
  generatorOpen.value = true;
}
function runGenerator() {
  generatorOpen.value = false;
  view.value = 'deck';
  moduleId.value = '';
  void generate(sourceModuleId.value, count.value);
}

const formOpen = ref(false);
const editing = ref<Flashcard | null>(null);
const draft = reactive({ front: '', back: '', moduleId: '' });
function openForm(card: Flashcard | null) {
  editing.value = card;
  draft.front = card?.front ?? '';
  draft.back = card?.back ?? '';
  draft.moduleId = card ? (card.moduleId ?? '') : hereId();
  formOpen.value = true;
}
async function saveForm() {
  const front = draft.front.trim();
  const back = draft.back.trim();
  if (!front || !back) return;
  const saved = editing.value
    ? await update(editing.value.id, { front, back })
    : await create({ front, back, moduleId: draft.moduleId || null });
  // com erro, o texto fica na folha para tentar de novo
  if (saved) formOpen.value = false;
}
async function removeEditing() {
  const card = editing.value!;
  const ok = await askConfirm({
    title: 'Excluir o cartão?',
    message: `"${card.front}" sai do baralho com o histórico de revisão dele.`,
    confirmText: 'Excluir',
    danger: true,
  });
  if (ok && (await discard(card.id))) formOpen.value = false;
}
</script>

<style scoped src="./PhoneAcademyCards.css"></style>
