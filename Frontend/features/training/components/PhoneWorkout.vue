<!--
  O treino acontecendo no celular: um exercício por vez, a série de agora aberta com a carga e as repetições no dedo, e
  o descanso que começa sozinho quando ela termina. Fechar a página não perde nada: o treino segue guardado no aparelho.
-->
<template>
  <PhoneAcademyPage
    ref="leaf"
    :title="draft.microcycleSessionId ? 'Treino de hoje' : 'Treino livre'"
    :sub="sub"
    art="training-arms"
    back-label="Voltar ao Campo de Treino"
    @close="$emit('close')"
  >
    <template #head>
      <span class="workout-clock" role="timer" aria-label="Tempo de treino">{{
        clockText(elapsed)
      }}</span>
    </template>

    <div v-if="!ex" class="lf-blank">
      <PhoneTrainingMedal name="armor" />
      <p><strong>Por onde começar?</strong>Escolha o primeiro exercício do catálogo.</p>
      <button type="button" class="lf-go" @click="sheet = 'add'">Escolher exercício</button>
    </div>

    <template v-else>
      <div ref="pips" class="pips" role="group" aria-label="Exercícios do treino">
        <button
          v-for="(item, i) in draft.exercises"
          :key="i"
          type="button"
          :class="{ 'is-done': isComplete(item), 'is-now': i === at }"
          :aria-current="i === at ? 'step' : undefined"
          :aria-label="`${i + 1}. ${item.name}${isComplete(item) ? ', feito' : ''}`"
          @click="goTo(i)"
        >
          <i>{{ isComplete(item) && i !== at ? '✓' : i + 1 }}</i>
        </button>
        <button type="button" class="is-add" aria-label="Adicionar exercício" @click="sheet = 'add'">
          <i>+</i>
        </button>
      </div>

      <div class="ex-title">
        <div>
          <h3>{{ ex.name }}</h3>
          <p>{{ exerciseLine }}</p>
        </div>
        <button type="button" class="lf-plain" aria-label="Mais opções" @click="sheet = 'more'">
          <span aria-hidden="true">•••</span>
        </button>
      </div>

      <section v-if="restLeft > 0" class="rest" aria-label="Descanso">
        <PhoneHourglass :left="restTotal ? restLeft / restTotal : 0" />
        <div>
          <p>Descanso de {{ durationText(restTotal) }}</p>
          <p class="rest-time" role="timer">{{ clockText(restLeft) }}</p>
          <div class="lf-row">
            <button type="button" class="lf-plain is-wide" @click="$emit('add-rest', 15)">+15 s</button>
            <button type="button" class="lf-plain is-wide" @click="$emit('skip-rest')">Pular</button>
          </div>
        </div>
      </section>

      <div v-else-if="hint" class="hint">
        <PhoneTrainingMedal name="plants" />
        <button type="button" class="hint-text" aria-label="Ver por quê" @click="sheet = 'why'">
          <strong>{{ hint.title }}</strong>
          {{ hint.text }}
        </button>
        <button v-if="hint.use" type="button" class="lf-plain" @click="$emit('accept-progression', at)">
          {{ hint.use }}
        </button>
      </div>

      <div v-else-if="over" class="lf-box">
        <PhoneTrainingMedal name="armor" />
        <div><strong>Treino completo</strong>Todas as séries feitas. Bom descanso!</div>
      </div>

      <div v-if="asked" class="left">
        <p>
          Quantas ainda faria na série {{ last!.set + 1 }}?
          <small>Opcional. Ajuda a sugerir a próxima carga.</small>
        </p>
        <div role="group" aria-label="Repetições que sobraram">
          <button
            v-for="n in [0, 1, 2, 3, 4]"
            :key="n"
            type="button"
            :aria-pressed="ex.sets[last!.set]?.rir === n"
            @click="patch(last!.set, { rir: ex.sets[last!.set]?.rir === n ? null : n })"
          >
            {{ n === 4 ? '4+' : n }}
          </button>
        </div>
      </div>

      <PhoneWorkoutSets
        :exercise="ex"
        :open="open"
        :next="next"
        @choose="chosen = $event"
        @patch="patch"
        @weight="setWeight"
        @complete="complete"
        @undo="undo"
      />

      <button v-if="over" type="button" class="lf-go is-next" @click="sheet = 'end'">
        Encerrar treino
      </button>
      <button
        v-else-if="isComplete(ex) && restLeft <= 0"
        type="button"
        class="lf-go is-next"
        @click="goTo(nextOpen(draft.exercises, at))"
      >
        Próximo exercício
      </button>
    </template>

    <template v-if="ex" #foot>
      <div class="lf-row">
        <button type="button" class="lf-plain is-wide" @click="sheet = 'swap'">Trocar</button>
        <button type="button" class="lf-plain is-wide" @click="sheet = 'pain'">Senti dor</button>
        <button type="button" class="lf-plain is-wide" @click="sheet = 'end'">Encerrar</button>
      </div>
    </template>

    <PhoneWorkoutPick
      v-if="sheet === 'add' || (sheet === 'swap' && ex)"
      :title="sheet === 'add' ? 'Adicionar exercício' : `Trocar ${ex!.name}`"
      :options="pickOptions"
      :empty="
        sheet === 'add'
          ? 'O catálogo está vazio. Cadastre os exercícios em Exercícios, no Campo de Treino.'
          : 'Nenhum parecido no catálogo.'
      "
      @close="sheet = null"
      @pick="onPick"
    />
    <PhoneWorkoutPain
      v-else-if="sheet === 'pain' && ex"
      :exercise="ex"
      :guidance="guidance"
      :busy="busy"
      :error="error"
      @close="sheet = null"
      @report="$emit('report-pain', $event)"
      @swap="swapFor"
    />
    <PhoneWorkoutEnd
      v-else-if="sheet === 'end'"
      :draft="draft"
      :elapsed="elapsed"
      :busy="busy"
      :error="error"
      @close="sheet = null"
      @rename="$emit('update-draft', { title: $event })"
      @finish="$emit('finish')"
      @discard="$emit('discard')"
    />
    <PhoneAcademyBottom
      v-else-if="sheet === 'why' && suggestion"
      :title="hint?.title ?? 'Sugestão'"
      @close="sheet = null"
    >
      <p class="lf-text">{{ suggestion.explanation }}</p>
      <p class="lf-small">{{ suggestion.ruleLabel }}</p>
      <div class="lf-row">
        <button type="button" class="lf-plain is-wide" @click="answerHint(false)">
          Manter como está
        </button>
        <button v-if="hint?.use" type="button" class="lf-go" @click="answerHint(true)">
          Usar {{ hint.use }}
        </button>
      </div>
    </PhoneAcademyBottom>
    <PhoneWorkoutMore
      v-else-if="sheet === 'more' && ex"
      :exercise="ex"
      @close="sheet = null"
      @update="setSets"
      @rest="$emit('start-rest', ex.restSeconds)"
      @remove="removeExercise"
    />
  </PhoneAcademyPage>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { askConfirm } from '~/composables/ui/useConfirm';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import PhoneAcademyPage from '~/features/academy/components/PhoneAcademyPage.vue';
import {
  MUSCLE_LABELS,
  type ActiveWorkoutDraft,
  type ExerciseItem,
  type PainSafetyGuidance,
  type ProgressionSuggestion,
  type WorkoutSetLog,
} from '../training.types';
import {
  catalogOptions,
  clockText,
  durationText,
  isComplete,
  lastMarkText,
  loadHint,
  nextOpen,
  repUnit,
  swapOptions,
  type PickOption,
} from '../phoneTraining';
import PhoneHourglass from './PhoneHourglass.vue';
import PhoneTrainingMedal from './PhoneTrainingMedal.vue';
import PhoneWorkoutEnd from './PhoneWorkoutEnd.vue';
import PhoneWorkoutMore from './PhoneWorkoutMore.vue';
import PhoneWorkoutPain, { type PainReport } from './PhoneWorkoutPain.vue';
import PhoneWorkoutPick from './PhoneWorkoutPick.vue';
import PhoneWorkoutSets from './PhoneWorkoutSets.vue';

const props = defineProps<{
  draft: ActiveWorkoutDraft;
  catalog: ExerciseItem[];
  suggestions: Record<string, ProgressionSuggestion>;
  guidance: PainSafetyGuidance | null;
  restLeft: number;
  restTotal: number;
  offline: boolean;
  busy: boolean;
  error: string | null;
}>();
const emit = defineEmits<{
  close: [];
  'update-draft': [patch: Partial<ActiveWorkoutDraft>];
  'accept-progression': [index: number];
  'dismiss-progression': [index: number];
  'substitute-exercise': [index: number, name: string];
  'add-exercise': [exercise: ExerciseItem];
  'start-rest': [seconds: number];
  'add-rest': [seconds: number];
  'skip-rest': [];
  'report-pain': [report: PainReport];
  finish: [];
  discard: [];
}>();

const sheet = ref<'add' | 'swap' | 'pain' | 'end' | 'why' | 'more' | null>(null);

const now = ref(Date.now());
const tick = setInterval(() => (now.value = Date.now()), 1000);
onBeforeUnmount(() => clearInterval(tick));
const elapsed = computed(() => (now.value - Date.parse(props.draft.startedAt)) / 1000);

const at = ref(Math.max(0, nextOpen(props.draft.exercises)));
const ex = computed(() => props.draft.exercises[at.value]);
/** uma série que a pessoa abriu para corrigir ou adiantar */
const chosen = ref<number | null>(null);
/** a última série concluída: a pergunta do descanso é sobre ela, quando é de repetições */
const last = ref<{ ex: number; set: number } | null>(null);
const next = computed(() => ex.value?.sets.findIndex((set) => !set.completed) ?? -1);
const over = computed(() => nextOpen(props.draft.exercises) < 0);
const open = computed(() => chosen.value ?? (props.restLeft > 0 ? -1 : next.value));
const unit = computed(() => repUnit(ex.value?.targetReps ?? ''));
const asked = computed(
  () =>
    unit.value === 'repetições' &&
    last.value?.ex === at.value &&
    chosen.value === null &&
    Boolean(ex.value?.sets[last.value.set]?.completed) &&
    (props.restLeft > 0 || over.value),
);

const suggestion = computed(() => props.suggestions[ex.value?.name.toLowerCase() ?? '']);
const hint = computed(() =>
  ex.value?.progressionDecision === 'pending' && next.value >= 0 ? loadHint(suggestion.value) : null,
);
const exerciseLine = computed(() => {
  const muscle = MUSCLE_LABELS[ex.value!.muscleGroup];
  return [muscle, lastMarkText(suggestion.value)].filter(Boolean).join(' · ');
});
const sub = computed(() => {
  const count = props.draft.exercises.length;
  let name = count === 1 ? '1 exercício' : `${count} exercícios`;
  if (props.draft.microcycleSessionId) name = props.draft.title;
  else if (!count) name = 'Sem roteiro';
  return props.offline ? `${name} · sem internet` : name;
});

const pips = ref<HTMLElement | null>(null);
const leaf = ref<InstanceType<typeof PhoneAcademyPage> | null>(null);
async function goTo(index: number) {
  if (index < 0) return;
  at.value = index;
  chosen.value = null;
  await nextTick();
  const row = pips.value;
  const pip = row?.children[index] as HTMLElement | undefined;
  if (row && pip) row.scrollTo?.({ left: pip.offsetLeft - (row.clientWidth - pip.offsetWidth) / 2 });
}

// o descanso da última série de um exercício acabou: o próximo já está aberto
watch(
  () => props.restLeft,
  (left, before) => {
    if (left > 0 || !before || !ex.value || !isComplete(ex.value) || chosen.value !== null) return;
    void goTo(nextOpen(props.draft.exercises, at.value));
  },
);

function setSets(sets: WorkoutSetLog[]) {
  emit('update-draft', {
    exercises: props.draft.exercises.map((item, i) => (i === at.value ? { ...item, sets } : item)),
  });
}
function patch(index: number, change: Partial<WorkoutSetLog>) {
  setSets(ex.value!.sets.map((set, i) => (i === index ? { ...set, ...change } : set)));
}
/** a carga nova vale também para as séries que ainda faltam */
function setWeight(index: number, weightKg: number) {
  setSets(
    ex.value!.sets.map((set, i) =>
      i === index || (i > index && !set.completed) ? { ...set, weightKg } : set,
    ),
  );
}
function complete(index: number) {
  const { restSeconds } = ex.value!;
  const remaining = props.draft.exercises.some((item, i) =>
    item.sets.some((set, j) => !set.completed && !(i === at.value && j === index)),
  );
  last.value = { ex: at.value, set: index };
  chosen.value = null;
  patch(index, { completed: true });
  leaf.value?.scrollToTop();
  if (remaining && restSeconds > 0) emit('start-rest', restSeconds);
  else emit('skip-rest');
}
function undo(index: number) {
  chosen.value = null;
  patch(index, { completed: false, rir: null, rpe: null });
}

async function removeExercise() {
  const index = at.value;
  const { name, sets } = ex.value!;
  const count = sets.filter((set) => set.completed).length;
  sheet.value = null;
  if (
    count &&
    !(await askConfirm({
      title: 'Tirar do treino?',
      message: `${name} sai com as séries já feitas.`,
      confirmText: 'Tirar',
      danger: true,
    }))
  )
    return;
  const exercises = props.draft.exercises.filter((_, i) => i !== index);
  last.value = null;
  chosen.value = null;
  at.value = Math.max(0, nextOpen(exercises, Math.min(index, Math.max(0, exercises.length - 1))));
  emit('update-draft', { exercises });
}

const pickOptions = computed(() =>
  sheet.value === 'swap' && ex.value
    ? swapOptions(props.catalog, ex.value)
    : catalogOptions(props.catalog),
);
function swapFor(name: string) {
  sheet.value = null;
  emit('substitute-exercise', at.value, name);
}
function onPick(option: PickOption) {
  if (sheet.value === 'swap') return swapFor(option.name);
  const item = props.catalog.find((c) => c.id === option.id);
  sheet.value = null;
  if (!item) return;
  const index = props.draft.exercises.length;
  emit('add-exercise', item);
  void nextTick(() => goTo(index));
}

function answerHint(use: boolean) {
  sheet.value = null;
  if (use) emit('accept-progression', at.value);
  else emit('dismiss-progression', at.value);
}
</script>

<style scoped src="./PhoneWorkout.css"></style>
