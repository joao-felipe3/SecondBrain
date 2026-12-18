<template>
  <section class="sheet sheet--pinned sheet--mentor" aria-label="Cena com o Mestre">
    <h2>Cena com o Mestre</h2>

    <!-- 1. o relatório da semana e o ajuste prometido na conversa anterior -->
    <template v-if="page === 'report'">
      <p class="sheet-note" :class="{ 'is-warning': note?.warn }" role="status">
        {{ note?.text ?? 'a semana que passou' }}
      </p>
      <dl v-if="week" class="mentor-ledger">
        <div v-for="line in ledger" :key="line.label" :class="{ 'is-warning': line.warn }">
          <dt>{{ line.label }}</dt>
          <dd>{{ line.value }}</dd>
        </div>
      </dl>
      <div
        v-if="week?.previous"
        class="mentor-promise"
        role="radiogroup"
        aria-labelledby="mentor-promise-text"
      >
        <p id="mentor-promise-text">
          Você prometeu: <q>{{ week.previous.adjustment }}</q> Cumpriu?
        </p>
        <div class="ink-choices">
          <label v-for="(label, key) in OUTCOME_LABEL" :key="key" class="ink-choice">
            <input v-model="outcome" type="radio" name="mentor-outcome" :value="key" />
            <span>{{ label }}</span>
          </label>
        </div>
      </div>
      <WaxSealButton
        emblem="quill"
        label="Conversar"
        busy-label="Conversar"
        @click="page = 'questions'"
      />
    </template>

    <!-- 2. as duas perguntas -->
    <template v-else-if="page === 'questions'">
      <p class="sheet-note" :class="{ 'is-warning': note?.warn }" role="status">
        {{ note?.text ?? 'escolha ou escreva' }}
      </p>
      <!-- respostas prontas pelos números da semana; "escrever" abre o campo para a resposta própria -->
      <div
        v-for="q in questions"
        :key="q.key"
        class="ink-field mentor-question"
        role="group"
        :aria-labelledby="`mentor-q-${q.key}`"
      >
        <div class="mentor-question__head">
          <span :id="`mentor-q-${q.key}`" :class="{ 'is-warning': missing[q.key] }">{{ q.label }}</span>
          <button v-if="q.options.length" type="button" class="ink-link" @click="toggleWriting(q.key)">
            {{ writing[q.key] ? 'opções' : 'escrever' }}
          </button>
        </div>
        <textarea
          v-if="writing[q.key] || !q.options.length"
          :ref="(el) => (fields[q.key] = el as HTMLTextAreaElement | null)"
          v-model="answers[q.key]"
          rows="2"
          :maxlength="MAX_ANSWER"
          :aria-labelledby="`mentor-q-${q.key}`"
          :aria-invalid="missing[q.key] || undefined"
        />
        <ul v-else class="ink-options">
          <li v-for="opt in q.options" :key="opt">
            <button
              type="button"
              class="ink-option"
              :aria-pressed="answers[q.key] === opt"
              :title="opt"
              @click="answers[q.key] = opt"
            >
              {{ opt }}
            </button>
          </li>
        </ul>
      </div>
      <button v-if="week" type="button" class="ink-link" @click="page = 'report'">
        ‹ voltar ao relatório
      </button>
      <WaxSealButton
        emblem="quill"
        label="Pedir conselho"
        busy-label="O Mestre pondera…"
        :busy="saving"
        @click="askCounsel"
      />
    </template>

    <!-- 3. o conselho da semana -->
    <template v-else>
      <p class="sheet-note" :class="{ 'is-warning': note?.warn }" role="status">
        {{ note?.text ?? nextTalk(week?.nextInDays ?? null) }}
      </p>
      <template v-if="counsel">
        <p class="mentor-counsel">{{ counsel.text }}</p>
        <p v-if="suggestion" class="mentor-suggestion">
          <strong>{{ suggestion.label }}</strong
          >: {{ suggestion.effect }}.
        </p>
        <p v-if="counsel.accepted" class="mentor-done">Conselho seguido.</p>
        <WaxSealButton
          v-else-if="suggestion && suggestion.kind !== 'keep'"
          emblem="quill"
          label="Seguir o conselho"
          busy-label="Ajustando…"
          :busy="accepting"
          @click="accept"
        />
      </template>
      <p v-else class="mentor-counsel">O Mestre guardou a conversa desta semana no Diário.</p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue';
import { toApiError } from '~/composables/api/http';
import { useApiFetch } from '~/composables/useApiFetch';
import { getUserId } from '~/composables/utils/userId';
import WaxSealButton from '~/features/chronicles/components/WaxSealButton.vue';
import {
  demoWeek,
  ledgerLines,
  nextTalk,
  OUTCOME_LABEL,
  type MentorOutcome,
  type MentorWeek,
} from '~/features/chronicles/mentor';

const emit = defineEmits<{ recorded: [] }>();

/** recado escrito na folha; `warn` em tinta vermelha */
interface SheetNote {
  text: string;
  warn?: boolean;
}

/** o Backend aceita até 600 letras por resposta */
const MAX_ANSWER = 600;

const { get, post } = useApiFetch();
const week = ref<MentorWeek | null>(null);
const page = ref<'report' | 'questions' | 'counsel'>('report');
const note = ref<SheetNote | null>(null);
const outcome = ref<MentorOutcome | null>(null);
type Question = 'learned' | 'adjustment';
const answers = reactive<Record<Question, string>>({ learned: '', adjustment: '' });
/** a pessoa preferiu escrever a própria resposta */
const writing = reactive<Record<Question, boolean>>({ learned: false, adjustment: false });
const fields: Partial<Record<Question, HTMLTextAreaElement | null>> = {};
const saving = ref(false);
const accepting = ref(false);
/** só marca o campo vazio depois de uma tentativa de pedir conselho */
const tried = ref(false);
const missing = computed<Record<Question, boolean>>(() => ({
  learned: tried.value && !answers.learned.trim(),
  adjustment: tried.value && !answers.adjustment.trim(),
}));
/** se o ajuste anterior não foi cumprido (ou só em parte), a primeira opção é tentar de novo */
const retryOption = computed(() => {
  const previous = week.value?.previous;
  if (!previous || (outcome.value !== 'not' && outcome.value !== 'partial')) return null;
  // a folha corta o texto longo com reticências; o Mestre recebe a frase inteira
  return `Tentar de novo: ${previous.adjustment.trim()}`;
});
const questions = computed(() => [
  { key: 'learned' as const, label: 'O que aprendeu?', options: week.value?.answers?.learned ?? [] },
  {
    key: 'adjustment' as const,
    label: 'O que ajustar?',
    options: [
      ...new Set([
        ...(retryOption.value ? [retryOption.value] : []),
        ...(week.value?.answers?.adjustment ?? []),
      ]),
    ].slice(0, 3),
  },
]);
const ledger = computed(() => (week.value ? ledgerLines(week.value.stats) : []));
const counsel = computed(() => week.value?.current?.counsel ?? null);
const suggestion = computed(() => week.value?.current?.suggestion ?? null);
const userPath = () => `/chronicles/${encodeURIComponent(getUserId())}`;

/** recusa do Backend (4xx) já vem em português; rede fora ou erro 5xx ficam com o texto da folha */
function refusalOr(err: unknown, fallback: string): string {
  const e = toApiError(err);
  return e.status >= 400 && e.status < 500 && e.serverMessage ? e.serverMessage : fallback;
}

// o aviso vermelho some quando as duas respostas estão dadas; trocar de página limpa o recado
watch(answers, () => {
  if (note.value?.warn && tried.value && !missing.value.learned && !missing.value.adjustment) {
    note.value = null;
  }
});

/** troca entre as opções prontas e o campo de escrever (a opção escolhida vira o começo do texto) */
async function toggleWriting(key: Question) {
  writing[key] = !writing[key];
  if (writing[key]) {
    await nextTick();
    fields[key]?.focus();
  }
}
watch(page, () => {
  note.value = null;
});

async function loadWeek() {
  try {
    const res = await get<MentorWeek>(`${userPath()}/mentor`);
    if (!res?.stats) throw new Error('semana sem números');
    week.value = res;
    page.value = res.current ? 'counsel' : 'report';
  } catch {
    // sem o relatório, a conversa continua: o Mestre só não mostra os números
    week.value = null;
    page.value = 'questions';
  }
}

async function askCounsel() {
  tried.value = true;
  const { learned: noLearned, adjustment: noAdjustment } = missing.value;
  if (noLearned || noAdjustment) {
    note.value = {
      text:
        noLearned && noAdjustment
          ? 'Escolha ou escreva o que aprendeu e o que ajustar.'
          : noLearned
            ? 'Falta dizer o que aprendeu.'
            : 'Falta dizer o que ajustar.',
      warn: true,
    };
    fields[noLearned ? 'learned' : 'adjustment']?.focus();
    return;
  }
  saving.value = true;
  note.value = null;
  try {
    await post(`${userPath()}/mentor-scene`, {
      learned: answers.learned,
      adjustment: answers.adjustment,
      previousOutcome: week.value?.previous ? outcome.value : null,
    });
    answers.learned = '';
    answers.adjustment = '';
    writing.learned = writing.adjustment = false;
    tried.value = false;
    emit('recorded');
    await loadWeek();
    page.value = 'counsel';
  } catch (err: unknown) {
    note.value = {
      text: refusalOr(err, 'O Mestre não pôde ouvir agora. Tente de novo mais tarde.'),
      warn: true,
    };
  } finally {
    saving.value = false;
  }
}

async function accept() {
  const current = week.value?.current;
  if (!current) return;
  accepting.value = true;
  note.value = null;
  try {
    await post(`${userPath()}/mentor-scene/${encodeURIComponent(current.entryId)}/accept`);
    if (current.counsel) current.counsel.accepted = true;
  } catch (err: unknown) {
    note.value = {
      text: refusalOr(err, 'O Mestre não pôde ajustar o plano agora. Tente de novo mais tarde.'),
      warn: true,
    };
  } finally {
    accepting.value = false;
  }
}

onMounted(() => {
  const demo = import.meta.dev ? new URLSearchParams(window.location.search).get('mentor_demo') : null;
  if (demo) {
    week.value = demoWeek(demo);
    page.value = demo === 'questions' ? 'questions' : week.value.current ? 'counsel' : 'report';
    return;
  }
  void loadWeek();
});
</script>

<style scoped src="~/features/chronicles/chronicles-room.css"></style>
<style scoped src="~/features/chronicles/mentor-sheet.css"></style>
