<template>
  <div class="start-tab">
    <h1 class="start-title text-center py-1">Começar</h1>

    <template v-if="view.status === 'offer'">
      <p class="lead">
        {{ again ? 'Quer tentar de outro jeito?' : 'Está difícil começar? Escolha um jeito.' }}
      </p>
      <button
        v-for="score in ways"
        :key="score.way"
        type="button"
        class="way"
        :class="{ 'is-pick': score.way === pick?.way }"
        :disabled="busy"
        @click="choose(score.way)"
      >
        <em v-if="score.way === pick?.way">{{ PICK_LABELS[pick.reason] }}</em>
        <strong>{{ START_WAYS[score.way].label }}</strong>
        <span>{{ START_WAYS[score.way].hint }}</span>
        <span v-if="score.total" class="score">{{ scoreText(score) }}</span>
      </button>
      <button type="button" class="link" :disabled="busy" @click="choose('not-now')">Agora não</button>
      <WhyLink
        id="start-help"
        class="why"
        :detail="`${task.name}: adiada ${task.postponeCount} vezes.`"
      />
    </template>

    <template v-else-if="view.status === 'asking'">
      <label v-if="now === 'tiny-step'" class="step">
        <strong>Qual é o menor passo possível?</strong>
        <input v-model="step" type="text" maxlength="120" placeholder="Ex.: abrir o arquivo" />
        <span>Faça só ele. Continuar é opcional.</span>
      </label>
      <div v-else-if="now === 'preview' && left > 0" class="looking">
        <strong>Abra o material e só olhe.</strong>
        <span class="clock" role="timer">{{ clock }}</span>
        <button type="button" class="link" @click="stop">Já olhei</button>
      </div>
      <WoopCard
        v-else-if="now === 'woop'"
        :task-id="taskId"
        :project-id="projectId"
        :target-name="String(task.name ?? '')"
        :target-description="String(task.description ?? '')"
      />
      <div v-if="left <= 0" class="question">
        <p class="lead">
          <template v-if="!now">Você escolheu “{{ START_WAYS[view.way].label }}”.<br /></template>
          Ajudou a começar?
        </p>
        <div class="answers">
          <button type="button" class="answer" :disabled="busy" @click="choose('helped')">Ajudou</button>
          <button type="button" class="answer" :disabled="busy" @click="choose('not-helped')">
            Não ajudou
          </button>
        </div>
        <button type="button" class="link" :disabled="busy" @click="choose('not-now')">
          Deixar pra lá
        </button>
      </div>
    </template>

    <p v-else class="lead" role="status">
      Combinado. Esta folha só volta se a tarefa for adiada de novo.
    </p>
    <p v-if="failed" class="lead" role="status">Não foi possível guardar agora.</p>
  </div>
</template>

<script setup lang="ts">
// Aba "Começar" da tarefa que vem sendo adiada (Fase 15B, item 18). Não bloqueia nada, e o passo escrito aqui não é
// guardado em lugar nenhum. A folha é recriada a cada tarefa.
import { computed, onBeforeUnmount, ref } from 'vue';
import WhyLink from '~/components/shared/WhyLink.vue';
import { useApi } from '~/composables/api/useApi';
import { useSettings } from '~/composables/useSettings';
import { isSuggestionOn } from '~/composables/utils/suggestions';
import WoopCard from '~/features/cognitive/components/WoopCard.vue';
import type { TaskLike } from '~/models/Task';
import { useStartHelps } from '~/features/mirror/composables/useStartHelps';
import {
  PICK_LABELS,
  PREVIEW_SECONDS,
  START_WAYS,
  scoreText,
  taskKeyOf,
  type StartHelpView,
  type StartWay,
  type WayScore,
} from '~/features/mirror/utils/startHelp';

// `tasks`, `projects` e `createOrEdit` vêm para todas as abas; declarados para não virarem atributos no HTML
const props = defineProps<{
  task: TaskLike;
  tasks?: unknown[];
  projects?: unknown[];
  createOrEdit?: string;
}>();

const { effective } = useSettings();
const { helpOf, set } = useStartHelps();
const view = ref<StartHelpView>(helpOf(props.task) ?? { status: 'hidden' });
/** O jeito escolhido agora, com a folha aberta; ao reabrir, só a pergunta aparece. */
const now = ref<StartWay | null>(null);
const again = ref(false);
const busy = ref(false);
const failed = ref(false);
const step = ref('');

const taskId = computed(() => taskKeyOf(props.task));
const projectId = computed(() => (typeof props.task.project === 'string' ? props.task.project : null));
/** Desligado no painel com a folha aberta, o destaque e o placar somem na hora. */
const learning = computed(() => isSuggestionOn(effective.value, 'start-help-learning'));
const pick = computed(() => (learning.value && view.value.status === 'offer' ? view.value.pick : null));
const ways = computed<WayScore[]>(() => {
  if (view.value.status !== 'offer') return [];
  const all = learning.value
    ? view.value.ways
    : (Object.keys(START_WAYS) as StartWay[]).map((way) => ({ way, helped: 0, total: 0 }));
  return all.filter(({ way }) => way !== 'woop' || effective.value.enabledModules?.woop !== false);
});

const left = ref(0);
const clock = computed(
  () => `${Math.floor(left.value / 60)}:${String(left.value % 60).padStart(2, '0')}`,
);
let timer: ReturnType<typeof setInterval> | null = null;
function stop() {
  if (timer) clearInterval(timer);
  timer = null;
  left.value = 0;
}
function startClock() {
  stop();
  // pelo relógio, e não por contagem: uma aba em segundo plano atrasa o intervalo
  const end = Date.now() + PREVIEW_SECONDS * 1000;
  left.value = PREVIEW_SECONDS;
  timer = setInterval(() => {
    left.value = Math.max(0, Math.ceil((end - Date.now()) / 1000));
    if (!left.value) stop();
  }, 500);
}
onBeforeUnmount(stop);

async function choose(choice: StartWay | 'helped' | 'not-helped' | 'not-now') {
  busy.value = true;
  const { data, error } = await useApi(`/mirror/start-help/${taskId.value}`).post({ choice });
  busy.value = false;
  failed.value = !!error || !data;
  if (failed.value) return;
  view.value = data as StartHelpView;
  set(taskId.value, view.value);
  again.value = choice === 'not-helped';
  now.value = choice in START_WAYS ? (choice as StartWay) : null;
  if (now.value === 'preview') startClock();
  else stop();
}
</script>

<style scoped>
.start-tab {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 0 5% 0.75rem;
  box-sizing: border-box;
  font-family: 'Irish Grover', cursive;
  color: #3e2723;
}
.start-title {
  margin: 0;
  font-size: 1.95rem;
  line-height: 1.1;
  letter-spacing: 0.02em;
  color: #3a1c08;
  text-shadow: 0 1px 0 rgba(255, 244, 214, 0.75);
}
.lead {
  margin: 0;
  text-align: center;
  font-size: 1rem;
  line-height: 1.4;
}
.way {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  padding: 0.7rem 0.85rem;
  border: 1.5px solid rgba(92, 58, 30, 0.3);
  border-radius: 10px;
  background: linear-gradient(180deg, rgba(250, 236, 198, 0.7) 0%, rgba(236, 211, 158, 0.52) 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 248, 226, 0.6),
    0 1px 3px rgba(45, 22, 6, 0.12);
  color: #3a1c08;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.way strong,
.step strong,
.looking strong {
  font-size: 1.05rem;
  font-weight: 400;
}
.way span,
.step span {
  font-size: 0.85rem;
  line-height: 1.35;
  color: #5a3820;
}
.way.is-pick {
  border-color: #8b2615;
}
.way em {
  font-size: 0.85rem;
  font-style: normal;
  color: #8b2615;
}
.way .score {
  color: #3a1c08;
}
.way:hover:not(:disabled),
.answer:hover:not(:disabled) {
  border-color: #8b5a2b;
}
.step,
.looking,
.question {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.looking,
.question {
  align-items: center;
}
.step input {
  padding: 7px 11px;
  border: 1.5px solid rgba(92, 58, 30, 0.38);
  border-radius: 8px;
  background: rgba(255, 248, 226, 0.72);
  color: #3e2723;
  font: inherit;
  font-size: 0.95rem;
}
.clock {
  font-size: 2.4rem;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}
.answers {
  display: flex;
  gap: 0.6rem;
}
.answer {
  padding: 6px 16px;
  border: 1.5px solid rgba(92, 58, 30, 0.45);
  border-radius: 8px;
  background: rgba(250, 236, 198, 0.8);
  color: #3a1c08;
  font: inherit;
  cursor: pointer;
}
.link {
  align-self: center;
  padding: 2px 6px;
  border: 0;
  background: none;
  color: #5a2806;
  font: inherit;
  font-size: 0.9rem;
  text-decoration: underline;
  cursor: pointer;
}
.why {
  align-self: center;
}
.start-tab button:disabled {
  opacity: 0.6;
  cursor: default;
}
.start-tab :is(button, input):focus-visible {
  outline: 2px solid #8b2615;
  outline-offset: 2px;
}
/* o plano do obstáculo é o mesmo de outras telas; aqui ele é escrito direto no papel */
.start-tab :deep(.woop-card) {
  margin: 0;
  padding: 0;
  border: 0;
  background: none;
  font-family: inherit;
}
.start-tab :deep(.woop-field input) {
  border: 1.5px solid rgba(92, 58, 30, 0.38);
  background: rgba(255, 248, 226, 0.72);
}
</style>
