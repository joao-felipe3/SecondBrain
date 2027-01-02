<!-- A trilha no celular: criar uma nova ou ajustar a que existe, em três partes que cabem na tela. -->
<template>
  <PhoneAcademyPage
    ref="page"
    :title="track ? 'Ajustes da trilha' : 'Nova trilha'"
    :sub="track ? track.title : 'O que você quer estudar?'"
    art="owl"
    :back-label="track ? 'Voltar' : 'Voltar à Academia'"
    @close="leave"
  >
    <PhoneAcademySeg v-model="section" :options="SECTIONS" label="Partes do formulário" />
    <p v-if="failed && error" class="lf-notice is-error" role="alert">{{ error }}</p>

    <form id="track-form" class="track-form" @submit.prevent="submit">
      <template v-if="section === 'track'">
        <label class="lf-field">
          Nome
          <input
            v-model="form.title"
            class="lf-input"
            maxlength="140"
            enterkeyhint="next"
            autocomplete="off"
            placeholder="Ex.: Filosofia grega"
          />
        </label>
        <label class="lf-field">
          Tema
          <input
            v-model="form.topic"
            class="lf-input"
            maxlength="180"
            autocomplete="off"
            placeholder="Ex.: Pré-socráticos e Platão"
          />
        </label>
        <label class="lf-field">
          <span class="hinted">Onde quero chegar <small>opcional</small></span>
          <textarea
            v-model="form.goal"
            class="lf-input"
            maxlength="400"
            placeholder="O que quer saber explicar no fim?"
          />
        </label>
        <label class="lf-field">
          <span class="hinted">Minha base hoje <small>para acertar o nível</small></span>
          <textarea
            v-model="form.currentBackground"
            class="lf-input"
            maxlength="600"
            placeholder="O que já leu ou estudou sobre isso?"
          />
        </label>
        <div class="pair">
          <div class="lf-field">
            Por semana
            <PhoneAcademyCount
              v-model="form.weeklyHours"
              label="Horas por semana"
              bare
              :min="WEEKLY_HOURS.min"
              :max="WEEKLY_HOURS.max"
              :unit="form.weeklyHours === 1 ? ' hora' : ' horas'"
            />
          </div>
          <div class="lf-field">
            Projeto
            <button
              type="button"
              class="project"
              :aria-label="`Projeto: ${projectName}. Trocar`"
              @click="picking = true"
            >
              <strong>{{ projectName }}</strong
              ><i aria-hidden="true">▾</i>
            </button>
          </div>
        </div>
        <p v-if="unlinks" class="lf-small" role="status">
          Os módulos deixam de acompanhar as tarefas do projeto de antes. Nada é apagado.
        </p>
        <label v-if="!track" class="lf-switch is-boxed">
          <span>Já montar o roteiro</span>
          <input v-model="autoPlan" type="checkbox" role="switch" />
        </label>
      </template>

      <template v-else-if="section === 'tutor'">
        <div class="who">
          <PhoneAcademyMedal name="sage" />
          <label class="lf-field">
            Nome do tutor
            <input
              v-model="form.tutorName"
              class="lf-input"
              maxlength="80"
              autocomplete="off"
              placeholder="Mentor da Academia"
            />
          </label>
        </div>
        <h3 class="lf-heading">Como ele ensina</h3>
        <div class="tones" role="group" aria-label="Como ele ensina">
          <button
            v-for="item in TONES"
            :key="item.id"
            type="button"
            :class="`is-${item.id}`"
            :aria-pressed="form.tone === item.id"
            @click="form.tone = item.id"
          >
            <i aria-hidden="true"><component :is="item.icon" :size="16" /></i>
            <strong>{{ item.label }}</strong>
            <small>{{ item.way }}</small>
          </button>
        </div>
        <p class="sample" :class="`at-${TONES.indexOf(tone) % 2}`" role="status">
          <small>Exemplo: por que o gelo boia?</small>
          {{ tone.sample }}
        </p>
        <h3 class="lf-heading">Nível</h3>
        <PhoneAcademySeg v-model="form.complexity" :options="LEVELS" label="Nível" />
      </template>

      <template v-else>
        <label class="lf-box lf-switch ai">
          <PhoneAcademyMedal name="owl" />
          <span>
            <strong>Usar IA nesta trilha</strong>
            <small class="lf-small">{{
              form.allowAi
                ? 'Para o tutor, os quizzes, os cartões e os resumos.'
                : 'Desligada: a Academia usa só o modo local.'
            }}</small>
          </span>
          <input v-model="form.allowAi" type="checkbox" role="switch" />
        </label>
        <ul class="shares" :class="{ 'is-off': !form.allowAi }">
          <li v-for="share in SHARES" :key="share.key">
            <label class="lf-switch">
              <span>
                <strong>{{ share.label }}</strong>
                <small class="lf-small">{{ share.why }}</small>
              </span>
              <input v-model="form[share.key]" type="checkbox" role="switch" :disabled="!form.allowAi" />
            </label>
          </li>
        </ul>
        <section class="goes" aria-live="polite">
          <h3>{{ form.allowAi ? 'O que a IA pode receber' : 'A IA não recebe nada' }}</h3>
          <ul>
            <li v-for="item in goes" :key="item.label" :class="{ 'is-kept': !item.on }">
              {{ item.label }}<span v-if="!item.on" class="academy-sr"> (não vai)</span>
            </li>
          </ul>
        </section>
      </template>
    </form>

    <template #foot>
      <p v-if="!canSubmit && section !== 'track'" class="lf-small lf-center">
        Falta o nome ou o tema, na parte Trilha.
      </p>
      <button type="submit" form="track-form" class="lf-go" :disabled="saving || !canSubmit">
        {{ saveText }}
      </button>
    </template>

    <PhoneAcademyBottom v-if="picking" title="Projeto da trilha" @close="picking = false">
      <ul class="lf-list projects">
        <li v-for="item in projectOptions" :key="item.id">
          <button type="button" :aria-pressed="form.projectId === item.id" @click="pick(item.id)">
            {{ item.name }}
          </button>
        </li>
      </ul>
    </PhoneAcademyBottom>
  </PhoneAcademyPage>
</template>

<script lang="ts">
export type TrackFormSection = 'track' | 'tutor' | 'privacy';
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowRight, Hammer, Heart, MessageCircleQuestion } from 'lucide-vue-next';
import { askConfirm } from '~/composables/ui/useConfirm';
import {
  COMPLEXITY_LABELS,
  type StudyComplexity,
  type StudyTrack,
  type StudyTrackPayload,
  type TutorTone,
} from '../academy.types';
import { useTrackForm, WEEKLY_HOURS } from '../composables/useTrackForm';
import PhoneAcademyBottom from './PhoneAcademyBottom.vue';
import PhoneAcademyCount from './PhoneAcademyCount.vue';
import PhoneAcademyMedal from './PhoneAcademyMedal.vue';
import PhoneAcademyPage from './PhoneAcademyPage.vue';
import PhoneAcademySeg from './PhoneAcademySeg.vue';

const props = defineProps<{
  track: StudyTrack | null;
  projects: Array<{ id: string; name: string }>;
  saving: boolean;
  error: string | null;
  firstSection?: TrackFormSection;
}>();
const emit = defineEmits<{
  cancel: [];
  save: [payload: StudyTrackPayload, autoPlan: boolean];
}>();

const SECTIONS = [
  { id: 'track', label: 'Trilha' },
  { id: 'tutor', label: 'Tutor' },
  { id: 'privacy', label: 'Privacidade' },
] as const;
const LEVELS = Object.entries(COMPLEXITY_LABELS).map(([id, label]) => ({
  id: id as StudyComplexity,
  label,
}));
/** a mesma pergunta respondida em cada tom, para comparar; são frases fixas, e não da IA */
const TONES = [
  {
    id: 'socratic',
    label: 'Socrático',
    way: 'Pergunta até você chegar lá',
    sample: 'O gelo é mais leve ou mais pesado que a água que ele afasta?',
    icon: MessageCircleQuestion,
  },
  {
    id: 'direct',
    label: 'Direto',
    way: 'Vai ao ponto, sem rodeio',
    sample: 'Congelada, a água ocupa mais espaço. Fica menos densa e boia.',
    icon: ArrowRight,
  },
  {
    id: 'practical',
    label: 'Prático',
    way: 'Exemplos e mão na massa',
    sample: 'Congele uma garrafa plástica cheia. Ela estufa, e por isso o gelo boia.',
    icon: Hammer,
  },
  {
    id: 'gentle',
    label: 'Acolhedor',
    way: 'Aos poucos, um passo de cada vez',
    sample: 'Vamos com calma. Primeiro: o que muda na água quando ela congela?',
    icon: Heart,
  },
] as const satisfies ReadonlyArray<{ id: TutorTone } & Record<string, unknown>>;
const SHARES = [
  {
    key: 'shareBackground',
    label: 'Enviar a minha base',
    why: 'O texto de “Minha base hoje”.',
  },
  {
    key: 'shareStudyHistory',
    label: 'Enviar o meu histórico',
    why: 'Módulos concluídos e onde você travou. Libera o diagnóstico da IA.',
  },
  {
    key: 'allowWebResearch',
    label: 'Pesquisar na web',
    why: 'Libera buscar links, perguntar com a web e a pesquisa profunda.',
  },
  {
    key: 'useMyNotes',
    label: 'Usar as minhas notas',
    why: 'Para sugerir cartões quando você pedir. As particulares nunca vão.',
  },
] as const;

const { form, payload, changed, canSubmit, unlinks } = useTrackForm(props.track);
const autoPlan = ref(true);
const section = ref<TrackFormSection>(props.firstSection ?? 'track');
const picking = ref(false);
/** o erro da sala só interessa aqui depois de tentar salvar */
const failed = ref(false);

const page = ref<InstanceType<typeof PhoneAcademyPage> | null>(null);
watch(section, () => page.value?.scrollToTop());

const tone = computed(() => TONES.find((item) => item.id === form.tone) ?? TONES[0]);
const goes = computed(() => {
  const ai = form.allowAi;
  return [
    { label: 'Tema', on: ai },
    ...(form.goal.trim() ? [{ label: 'Objetivo', on: ai }] : []),
    { label: 'Ritmo', on: ai },
    { label: 'Módulos', on: ai },
    { label: 'Cartões', on: ai },
    { label: 'Perguntas e respostas', on: ai },
    ...(form.currentBackground.trim() ? [{ label: 'Sua base', on: ai && form.shareBackground }] : []),
    { label: 'Histórico', on: ai && form.shareStudyHistory },
    { label: 'Notas', on: ai && form.useMyNotes },
  ];
});

const projectOptions = computed(() => [{ id: '', name: 'Sem projeto' }, ...props.projects]);
const projectName = computed(() =>
  form.projectId
    ? (props.projects.find((item) => item.id === form.projectId)?.name ?? 'Projeto vinculado')
    : 'Nenhum',
);
function pick(id: string) {
  form.projectId = id;
  picking.value = false;
}

const saveText = computed(() => {
  if (!props.saving) return props.track ? 'Salvar' : 'Criar trilha';
  return !props.track && autoPlan.value ? 'Montando o roteiro…' : 'Salvando…';
});

function submit() {
  if (!canSubmit.value || props.saving) return;
  if (props.track && !changed.value) return emit('cancel');
  failed.value = true;
  emit('save', payload(), autoPlan.value);
}

/** com algo mudado e ainda não salvo, pergunta antes de sair */
async function mayLeave(): Promise<boolean> {
  if (!changed.value || props.saving) return true;
  return askConfirm({
    title: 'Sair sem salvar?',
    message: props.track
      ? 'O que você mudou nesta trilha se perde.'
      : 'A trilha ainda não foi criada, e o que você escreveu se perde.',
    confirmText: 'Sair',
    cancelText: 'Continuar aqui',
    danger: true,
  });
}
async function leave() {
  if (await mayLeave()) emit('cancel');
}

// trocar de sala pela barra de baixo também deixaria o texto para trás; `beforeResolve` vem depois do botão voltar do
// aparelho, que fecha primeiro a lista de projetos ou esta página
const router = useRouter();
let stop: (() => void) | undefined;
onMounted(() => {
  stop = router?.beforeResolve?.(() => mayLeave());
});
onBeforeUnmount(() => stop?.());
</script>

<style scoped src="./PhoneAcademyForm.css"></style>
