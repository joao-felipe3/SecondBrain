<template>
  <!-- sem conversa, o bloco não aparece; e uma falha aqui nunca impede de encerrar o dia -->
  <section v-if="conversation && isOn('debrief')" class="debrief" aria-labelledby="debrief-title">
    <h3 id="debrief-title">Uma conversa rápida <small>opcional</small></h3>
    <p v-if="done" class="hint" role="status">Guardado. Isso ajuda a prever e a escolher melhor.</p>
    <template v-else>
      <p>
        <strong>{{ conversation.story.task.name }}</strong
        >. {{ reasonText(conversation) }}
      </p>
      <details>
        <summary>Ver a história da tarefa</summary>
        <ul>
          <li v-for="line in storyLines(conversation.story)" :key="line">{{ line }}</li>
        </ul>
      </details>
      <p :id="`debrief-${question}`" class="question">
        {{ questionText(question, conversation) }}
        <small>{{ step + 1 }} de {{ conversation.questions.length }}</small>
      </p>
      <div class="options" role="group" :aria-labelledby="`debrief-${question}`">
        <button
          v-for="option in options"
          :key="option.id"
          type="button"
          class="option"
          :disabled="busy"
          @click="choose(option.id)"
        >
          {{ option.label }}
        </button>
      </div>
      <div class="ways">
        <button type="button" class="link" :disabled="busy" @click="choose(null)">
          Não sei, próxima
        </button>
        <button type="button" class="link" :disabled="busy" @click="finish">
          {{ Object.keys(answers).length ? 'Parar por aqui' : 'Hoje não' }}
        </button>
        <WhyLink id="debrief" text="Por que perguntar?" />
      </div>
      <p v-if="failed" class="hint" role="status">Não foi possível guardar agora.</p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import WhyLink from '~/components/shared/WhyLink.vue';
import { useSuggestions } from '~/composables/useSuggestions';
import { useApi } from '~/composables/api/useApi';
import { storyLines } from '~/features/journal/utils/journal';
import {
  optionsFor,
  questionText,
  reasonText,
  type Answers,
  type Conversation,
} from '~/features/mirror/utils/debrief';

const { isOn } = useSuggestions();

/** `refresh` muda quando uma tarefa é concluída com o painel aberto. */
const props = defineProps<{ day: string; refresh?: number }>();

const conversation = ref<Conversation | null>(null);
const answers = ref<Answers>({});
const step = ref(0);
const done = ref(false);
const busy = ref(false);
const failed = ref(false);

const question = computed(() => conversation.value!.questions[step.value]!);
const options = computed(() => optionsFor(question.value, conversation.value!, answers.value));

async function load() {
  const { day } = props;
  const { data, error } = await useApi(`/mirror/conversation?day=${day}`).get<{
    conversation: Conversation | null;
  }>();
  // quem já começou a responder não perde o lugar
  if (error || day !== props.day || Object.keys(answers.value).length || done.value) return;
  conversation.value = data?.conversation ?? null;
  step.value = 0;
}

async function choose(id: string | null) {
  if (id) answers.value = { ...answers.value, [question.value]: id };
  if (step.value + 1 < conversation.value!.questions.length) step.value += 1;
  else await finish();
}

const send = (current: Conversation) =>
  useApi('/mirror/conversation').post({
    day: current.day,
    taskId: current.story.task.id,
    ...answers.value,
  });

async function finish() {
  if (busy.value || !conversation.value) return;
  busy.value = true;
  const answered = Object.keys(answers.value).length > 0;
  const { error } = await send(conversation.value);
  busy.value = false;
  // 409: outra tela já respondeu a conversa de hoje
  failed.value = !!error && error.status !== 409;
  if (failed.value) return;
  if (answered) done.value = true;
  else conversation.value = null;
}

/** Fechar o painel no meio guarda o que já foi respondido. */
function keepPartial() {
  if (conversation.value && !done.value && !busy.value && Object.keys(answers.value).length) {
    void send(conversation.value);
  }
}

watch(
  () => props.day,
  () => {
    keepPartial();
    conversation.value = null;
    answers.value = {};
    done.value = false;
    failed.value = false;
    void load();
  },
  { immediate: true },
);
watch(() => props.refresh, load);
onBeforeUnmount(keepPartial);
</script>

<style scoped>
.debrief {
  margin-bottom: 14px;
  padding-top: 10px;
  border-top: 1px solid rgba(90, 55, 20, 0.3);
}
h3 {
  margin: 0 0 4px;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.05rem;
}
h3 small,
.question small {
  font-family: inherit;
  font-size: 0.8em;
  font-weight: 400;
  color: #6a4520;
}
p {
  margin: 0 0 8px;
  overflow-wrap: anywhere;
}
.hint {
  font-size: 0.9rem;
  font-style: italic;
  color: #6a4520;
}
.question {
  margin-top: 10px;
  font-weight: 700;
}
details {
  font-size: 0.9rem;
}
summary {
  color: #6a4520;
  cursor: pointer;
}
details ul {
  margin: 4px 0 8px;
  padding-left: 18px;
}
.options {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.option {
  min-height: 2.3rem;
  padding: 4px 12px;
  border: 1px solid rgba(74, 42, 12, 0.5);
  border-radius: 999px;
  background: rgba(255, 244, 214, 0.6);
  color: inherit;
  font: inherit;
  font-size: 0.92rem;
  text-align: left;
  cursor: pointer;
}
.option:hover:not(:disabled) {
  background: rgba(253, 224, 71, 0.45);
}
.ways {
  display: flex;
  gap: 18px;
  margin-top: 6px;
}
.link {
  min-height: 2rem;
  padding: 0;
  border: 0;
  background: none;
  color: #6a4520;
  font: inherit;
  font-size: 0.9rem;
  text-decoration: underline;
  cursor: pointer;
}
.option:focus-visible,
.link:focus-visible,
summary:focus-visible {
  outline: 2px solid #6a4520;
  outline-offset: 2px;
}
</style>
