<template>
  <div class="day-viewport">
    <!-- Desktop e tablet deitado: o gabinete pintado, com a linha do tempo no rolo central -->
    <div v-if="layoutMode === 'scene'" class="stage">
      <img
        class="bg"
        :src="DAY_BG_URL"
        alt="Gabinete do Estrategista da Guilda"
        decoding="async"
        draggable="false"
      />

      <!-- a cena ganha vida: estandartes que balançam e chamas nas tochas, velas e na fogueira -->
      <DayProps />
      <DayLights />
      <DayFlames />
      <DayGears @open="routine.show()" />

      <!-- placa pendurada: a data, com as setas para o dia anterior e o seguinte -->
      <header class="sign" :style="rectStyle(DAY_RECTS.sign)">
        <button
          v-if="!showNow"
          type="button"
          class="arrow"
          aria-label="Dia anterior"
          @click="day.go(-1)"
        >
          <svg class="arrow-icon" viewBox="0 0 10 10" aria-hidden="true">
            <path d="M6.5 1.5 3 5l3.5 3.5" />
          </svg>
        </button>
        <h1 class="sign-title" aria-live="polite" :aria-label="title">
          <span class="sign-weekday">{{ titleParts.weekday }}</span>
          <span class="sign-date">{{ titleParts.date }}</span>
        </h1>
        <button v-if="!showNow" type="button" class="arrow" aria-label="Dia seguinte" @click="day.go(1)">
          <svg class="arrow-icon" viewBox="0 0 10 10" aria-hidden="true">
            <path d="M3.5 1.5 7 5 3.5 8.5" />
          </svg>
        </button>
      </header>

      <!-- rolo central: a linha do tempo do dia acordado -->
      <section
        class="scroll"
        :class="{ 'is-expanded': expanded }"
        :style="expanded ? undefined : rectStyle(DAY_RECTS.scroll)"
        aria-label="Linha do tempo do dia"
      >
        <p v-if="!day.budget.value" class="empty">
          {{ offline ? 'A rotina aparece quando a conexão voltar.' : 'Lendo a rotina do dia…' }}
        </p>
        <NightPlanCard
          v-else-if="nightOffer.length && showNow"
          :focuses="nightOffer"
          :swapped="night.swapped.value"
          :busy="night.busy.value"
          @accept="answerNight('accept')"
          @ignore="answerNight('ignore')"
          @undo="answerNight('undo')"
          @swap="answerNight('swap', $event)"
        />
        <DayNow
          v-else-if="showNow"
          :state="now"
          :due="dueAnchor"
          :away-until="day.plan.value.away?.to"
          @start="startQuest"
          @happened="onCompleteAnchor"
          @skipped="onSkipAnchor"
          @full-day="setView('day')"
          :can-reschedule="hasPlaced"
          :light="day.plan.value.lightDay"
          :cycle-day="day.plan.value.cycleDay"
          :training="day.plan.value.trainingDay"
          @reschedule="reschedule"
          @close-day="closing.show(day.date.value)"
          @open-plan="openPlan"
        />
        <template v-else>
          <DayTimeline
            :budget="{ ...day.budget.value, windows: day.windows.value }"
            :anchors="day.anchors.value"
            :chips-in="day.chipsIn"
            :used="day.used"
            :selected="selected"
            :done="day.done.value"
            :name-of="nameOfTask"
            :dragging="dragging"
            :accepts="accepts"
            :sortable="sortable"
            :future="day.isFuture.value"
            :wide="expanded"
            :now="day.isToday.value ? minute : null"
            @select="toggleSelected"
            @move="place"
            @pick-window="onPickWindow"
            @unassign="day.unassign"
            @complete-anchor="onCompleteAnchor"
            @open-anchor="anchorPanel.show"
          />
        </template>
      </section>

      <!-- faixa no rolo de cima: a legenda e o botão ficam fora do pergaminho, que é só da linha do tempo -->
      <div
        v-if="!showNow"
        class="cap"
        :class="{ 'is-expanded': expanded }"
        :style="expanded ? undefined : rectStyle(DAY_TIMELINE_CAP)"
      >
        <div class="cap-left">
          <button type="button" class="expand" @click="backToNow">← Agora</button>
          <!-- ampliada, a bancada fica coberta: o botão dela vem para cá -->
          <button v-if="expanded" type="button" class="expand" @click="distribute">
            Distribuir dia
          </button>
          <button v-if="hasPlaced" type="button" class="expand" @click="day.clearDay">Limpar</button>
          <button v-if="hasPlaced && day.isToday.value" type="button" class="expand" @click="reschedule">
            Atrasei, reorganizar
          </button>
        </div>
        <p v-if="day.budget.value && !day.budget.value.hasRoutine" class="hint">
          <button
            type="button"
            class="hint-link"
            title="Sem rotina cadastrada, o dia vai das 7h às 23h"
            @click="routine.show()"
          >
            Criar rotina
          </button>
        </p>
        <button
          type="button"
          class="expand"
          :aria-pressed="expanded"
          :title="expanded ? 'Recolher a linha do tempo (Esc)' : 'Ampliar a linha do tempo'"
          @click="expanded = !expanded"
        >
          {{ expanded ? '⤡ Recolher' : '⤢ Ampliar' }}
        </button>
      </div>

      <!-- folha presa à direita: o relógio do dia no "agora", o orçamento na linha do tempo -->
      <aside
        class="sheet"
        :style="rectStyle(DAY_RECTS.sheet)"
        :aria-label="showNow ? 'Relógio do dia' : 'Orçamento do dia'"
      >
        <DayDial
          v-if="showNow && day.budget.value"
          :budget="day.budget.value"
          :done="day.done.value"
          :minute="minute"
          @open="setView('day')"
        />
        <DayBudgetSheet
          v-else
          :budget="day.budget.value"
          :planned="day.planned.value"
          :overcommit="day.overcommit.value"
          :day-factor="day.dayFactor.value"
          :light-week="day.lightWeek.value"
          :recovery-day="day.recoveryDay.value"
          :energy="day.energyFit.value"
        />
      </aside>

      <!-- placa dos medalhões: os pilares da Durabilidade -->
      <DayDurabilityHud :style="rectStyle(DAY_RECTS.gems)" />

      <!-- rolo de baixo: a bandeja de fichas -->
      <DayTray
        v-if="!showNow"
        class="tray"
        :class="{ 'is-expanded': expanded }"
        :style="expanded ? undefined : rectStyle(DAY_RECTS.tray)"
        :chips="day.tray.value"
        :selected="selected"
        :sortable="traySortable"
        :light="day.plan.value.lightDay"
        @select="toggleSelected"
      />
      <!-- no "agora" o rolo de baixo está livre: as prioridades da semana -->
      <div v-else class="week" :style="rectStyle(DAY_RECTS.tray)">
        <WeekPriorities />
      </div>

      <!-- placa da bancada: ações -->
      <nav class="bench" :style="rectStyle(DAY_RECTS.bench)" aria-label="Ações do dia">
        <button v-if="!showNow" type="button" class="plaque" @click="distribute">
          <span class="plaque-text">Distribuir dia</span>
        </button>
        <button
          v-if="!showNow"
          type="button"
          class="plaque"
          :disabled="!makerTargetId"
          @click="openMaker"
        >
          <span class="plaque-text">Iniciar bloco</span>
        </button>
        <button type="button" class="plaque" @click="closing.show(day.date.value)">
          <span class="plaque-text">Encerrar o dia</span>
        </button>
        <button v-if="freshStartDue" type="button" class="plaque" @click="freshStartOpen = true">
          <span class="plaque-text">🌅 Recomeço</span>
        </button>
        <button
          v-if="monitoring.isEnabled.value"
          type="button"
          class="plaque"
          @click="monitoring.openDrawer()"
        >
          <span class="plaque-text">Torre de Vigília</span>
        </button>
        <span
          v-if="unlockedSkillsCount > 0"
          class="plaque"
          :title="`${unlockedSkillsCount} habilidade(s) desbloqueada(s) ativa(s) no plano do dia`"
        >
          <span class="plaque-text">✨ {{ unlockedSkillsCount }} hab.</span>
        </span>
      </nav>
    </div>

    <!-- Celular: as janelas do dia em lista, com a fita de missões à mão -->
    <PhoneDay
      v-else-if="layoutMode === 'phone'"
      :day="day"
      :title="shortTitle"
      :now="day.isToday.value ? minute : null"
      :selected="selected"
      :now-view="showNow"
      :state="now"
      :sortable="sortable"
      :tray-sortable="traySortable"
      @view="setView"
      @select="toggleSelected"
      @move="place"
      @reschedule="reschedule"
      @pick-window="onPickWindow"
      @complete-anchor="onCompleteAnchor"
      @skip-anchor="onSkipAnchor"
      @distribute="
        selected = null;
        distribute();
      "
      @close-day="closing.show(day.date.value)"
      @open-anchor="anchorPanel.show"
      @open-plan="openPlan"
      @edit-routine="routine.show()"
    >
      <NightPlanCard
        v-if="nightOffer.length"
        class="ph-paper"
        :focuses="nightOffer"
        :swapped="night.swapped.value"
        :busy="night.busy.value"
        phone
        @accept="answerNight('accept')"
        @ignore="answerNight('ignore')"
        @undo="answerNight('undo')"
        @swap="answerNight('swap', $event)"
      />
    </PhoneDay>

    <p v-if="notice" class="notice" role="status">
      {{ notice }}
      <button
        v-for="action in noticeActions"
        :key="action.label"
        type="button"
        class="notice-action"
        @click="act(action)"
      >
        {{ action.label }}
      </button>
    </p>

    <EffortHint
      v-else-if="
        forecast && isOn('effort-forecast') && !effortPrompt && (layoutMode === 'phone' || !showNow)
      "
      :forecast="forecast"
      :busy="nudging"
      @nudge="onNudge"
    />

    <DayClosing @progress="day.loadDone()" />
    <AnchorPanel
      :day="day.date.value"
      :future="day.isFuture.value"
      :anchors="day.anchors.value"
      :chips="day.chips.value"
      :windows="day.windows.value"
      :tasks="openTasks"
      @happened="onCompleteAnchor"
      @skipped="onSkipAnchor"
      @undo="onUndoAnchor"
      @start="startQuest"
    />
    <RoutineEditor :day="day.date.value" />

    <FreshStartModal :open="freshStartOpen" @close="freshStartOpen = false" @applied="onFreshStart" />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { offline } from '~/composables/offline/connection';
import { useUiGuildStore } from '~/stores/uiGuild';
import { useAbsence } from '~/features/absence/composables/useAbsence';
import { useDay } from '~/features/day/composables/useDay';
import { useDayClosing } from '~/features/day/composables/useDayClosing';
import { isHomeAnchor } from '~/composables/utils/dayClosing';
import {
  DAY_BG_URL,
  DAY_RECTS,
  DAY_TIMELINE_CAP,
  rectStyle,
} from '~/features/day/composables/useDayScene';
import { addDays, dayToDate, dayToDeadline, deadlineDay } from '~/composables/utils/dayKeys';
import { canEnter } from '~/composables/utils/dayMoves';
import { clock } from '~/composables/utils/dayAllocation';
import type { DayDrop } from '~/features/day/composables/vDaySortable';
import DayTimeline from '~/features/day/components/DayTimeline.vue';
import DayNow from '~/features/day/components/DayNow.vue';
import NightPlanCard from '~/features/day/components/NightPlanCard.vue';
import { useNightPlan, type NightChoice } from '~/features/day/composables/useNightPlan';
import DayDial from '~/features/day/components/DayDial.vue';
import { nowState } from '~/composables/utils/dayNow';
import DayBudgetSheet from '~/features/day/components/DayBudgetSheet.vue';
import DayTray from '~/features/day/components/DayTray.vue';
import WeekPriorities from '~/features/planning/components/WeekPriorities.vue';
import { openWhy, useSuggestions } from '~/composables/useSuggestions';
import { useEffortPrompt } from '~/composables/useEffortPrompt';
import EffortHint from '~/features/day/components/EffortHint.vue';
import type { NudgeDirection } from '~/features/day/composables/useDayEffort';
import PhoneDay from '~/features/day/components/PhoneDay.vue';
import DayProps from '~/features/day/components/DayProps.vue';
import DayLights from '~/features/day/components/DayLights.vue';
import DayFlames from '~/features/day/components/DayFlames.vue';
import DayGears from '~/features/day/components/DayGears.vue';
import FreshStartModal from '~/features/cognitive/components/FreshStartModal.vue';
import { useApiFetch } from '~/composables/useApiFetch';
import { useSettings } from '~/composables/useSettings';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import { getUserId } from '~/composables/utils/userId';
import DayClosing from '~/features/day/components/DayClosing.vue';
import AnchorPanel from '~/features/day/components/AnchorPanel.vue';
import { useAnchorPanel } from '~/features/day/composables/useAnchorPanel';
import { firstQuestCandidates, isAnsweredAnchor } from '~/composables/utils/anchorStack';
import { useTaskStore } from '~/stores/task';
import { isRecurringTemplate } from '~/stores/task.helpers';
import RoutineEditor from '~/features/day/components/RoutineEditor.vue';
import { useRoutineEditor } from '~/features/day/composables/useRoutineEditor';
import DayDurabilityHud from '~/features/day/components/DayDurabilityHud.vue';
import { useDurability } from '~/composables/useDurability';
import { useHelpOffer } from '~/composables/useHelpOffer';

const router = useRouter();
/** O plano mora na Evolução (ADR-038): daqui só se vai até ele. */
const openPlan = () => void router.push('/evolution?tab=rhythm');

const { comeback } = useAbsence();
const freshStartOpen = ref(false);
/** Hoje é um marco (segunda, começo do mês…): só então o recomeço ganha uma placa. */
const freshStartDue = ref(false);
function onFreshStart() {
  freshStartDue.value = false;
  say('Marco de Recomeço aplicado com sucesso!');
}
const { effective: daySettings } = useSettings();
const freshStartEnabled = computed(() => daySettings.value.enabledModules?.freshStart !== false);
const { get: apiGet } = useApiFetch();
/** O recomeço não disputa com a ajuda de um dia ruim; o ritual continua na placa da sala. */
const { help } = useHelpOffer();
const { ensureCharacter } = useCharacter();
import { openMakerBlock } from '~/features/pomodoro/composables/useMakerBlock';
import { cyclePlan } from '~/composables/useCyclePlan';
import { makerRhythmNote } from '~/features/mirror/utils/cyclePlan';
import { usePomodoro } from '~/composables/usePomodoro';
import { useMonitoring } from '~/composables/useMonitoring';
import { currentCharacter, useCharacter } from '~/composables/useCharacter';

const monitoring = useMonitoring();
const unlockedSkillsCount = computed(
  () =>
    ((currentCharacter.value as { unlockedSkillIds?: string[] } | null)?.unlockedSkillIds ?? []).length,
);

// ---- duas visões do dia: "agora" (uma coisa só, o padrão) e o dia inteiro; fica lembrada a última usada ----
const VIEW_KEY = 'day-view';
const view = ref<'now' | 'day'>('now');
const minute = ref(0);
let clockTimer: ReturnType<typeof setInterval> | null = null;
function setView(next: 'now' | 'day') {
  view.value = next;
  try {
    window.localStorage.setItem(VIEW_KEY, next);
  } catch {
    // armazenamento bloqueado: a escolha vale só até fechar a tela
  }
}
function startClock() {
  try {
    if (window.localStorage.getItem(VIEW_KEY) === 'day') view.value = 'day';
  } catch {
    // sem armazenamento, abre no "agora"
  }
  // só no desenvolvimento: /day?agora=14:30 simula a hora
  const query = import.meta.dev ? new URLSearchParams(window.location.search).get('agora') : null;
  if (query !== null) view.value = 'now';
  const [h, m] = (query ?? '').split(':').map(Number);
  const tick = () => {
    const date = new Date();
    minute.value = h ? h * 60 + (m || 0) : date.getHours() * 60 + date.getMinutes();
  };
  tick();
  // a cada meia volta do relógio, também o que foi feito (o foco pode terminar com a tela aberta)
  clockTimer = setInterval(() => {
    tick();
    if (day.isToday.value) void day.loadDone();
  }, 30_000);
}

const route = useRoute();
const uiGuild = useUiGuildStore();
const day = useDay();
const night = useNightPlan(day.date, minute);
/** Só para hoje, e enquanto ainda há dia pela frente. */
const nightOffer = computed(() =>
  day.isToday.value && now.value.phase !== 'over' ? night.offered.value : [],
);
watch(night.acceptedIds, (ids) => (day.focusIds.value = ids));
async function answerNight(choice: NightChoice, taskId?: string) {
  const problem = await night.answer(choice, taskId);
  // o dia guardado mudou no servidor
  if (choice === 'accept' || choice === 'undo') await day.refreshLayout();
  if (problem) return say(problem);
  const undo = { label: 'Desfazer', run: () => void answerNight('undo') };
  if (choice === 'accept') say('Os focos entraram no seu dia.', [undo]);
  else if (choice === 'ignore') say('Sugestão ignorada.', [undo]);
}
const closing = useDayClosing();
const routine = useRoutineEditor();
watch(routine.version, () => void day.load());
const anchorPanel = useAnchorPanel();
watch(anchorPanel.version, () => void day.load());
// o aviso de que a hora da âncora chegou traz aqui: o painel dela abre com as âncoras do dia
watch(
  () => route?.query?.anchor,
  (blockId) => {
    if (typeof blockId !== 'string' || !blockId) return;
    anchorPanel.show(blockId);
    // sem isto, recarregar a página traria o painel de volta
    void router.replace({ query: { ...route.query, anchor: undefined } });
  },
  { immediate: true },
);
const taskStore = useTaskStore();
/** O que se pode prender a uma âncora: tarefas abertas, fora da estante e que não são o modelo de um hábito. */
const openTasks = computed(() =>
  taskStore.tasks
    .filter((t) => !t.isConcluded && !t.shelf && !isRecurringTemplate(t))
    .map((t) => ({ id: String(t._id ?? t.id), name: String(t.name ?? '') })),
);
const durability = useDurability();
const pomodoro = usePomodoro();

/** Só decidido no cliente (nulo no servidor), para o HTML do servidor não divergir do da hidratação. */
const { isPhone } = usePhoneLayout();
const layoutMode = computed(() => (isPhone.value === null ? null : isPhone.value ? 'phone' : 'scene'));

const title = computed(() => {
  const text = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(dayToDate(day.date.value));
  return text.charAt(0).toUpperCase() + text.slice(1);
});

/** "Quarta, 23 dez": no celular o título divide a linha com as setas. */
const shortTitle = computed(() =>
  title.value.replace('-feira', '').replace(/ de (\p{L}{3})\p{L}*$/u, ' $1'),
);

/** A placa tem duas linhas (dia da semana e data): numa só o texto passava da madeira. */
const titleParts = computed(() => {
  const [weekday, ...rest] = title.value.split(', ');
  return { weekday: weekday ?? '', date: rest.join(', ') };
});

// ---- colocar fichas: arrastar, ou tocar na ficha e depois na janela (teclado e celular) ----
const selected = ref<string | null>(null);
/** A linha do tempo aberta sobre a cena: o rolo da arte é pequeno para uma agenda cheia. */
const expanded = ref(false);
const onEscape = (e: KeyboardEvent) => {
  if (e.key === 'Escape') expanded.value = false;
};
/** Missão sendo arrastada: as janelas mostram se ela entra. */
const dragging = ref<string | null>(null);
const notice = ref('');
/** Botões do aviso: desfazer o empurrão, ou mandar para amanhã o que ficou de fora. */
const noticeActions = ref<Array<{ label: string; run: () => void }>>([]);
let noticeTimer: ReturnType<typeof setTimeout> | null = null;
const say = (text: string, actions: Array<{ label: string; run: () => void }> = []) => {
  notice.value = text;
  noticeActions.value = actions;
  if (noticeTimer) clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => (notice.value = ''), actions.length ? 12_000 : 3500);
};
const act = (action: { run: () => void }) => {
  notice.value = '';
  action.run();
};

const toggleSelected = (id: string) => (selected.value = selected.value === id ? null : id);
/** O custo previsto da missão selecionada, com "mais leve" e "mais pesada". */
const { isOn } = useSuggestions();
const forecast = computed(() => (selected.value ? day.forecastOf(selected.value) : null));
/** A pergunta da missão concluída usa o mesmo lugar da tela. */
const { prompt: effortPrompt } = useEffortPrompt();
const nudging = ref(false);
async function onNudge(direction: NudgeDirection) {
  if (!selected.value) return;
  nudging.value = true;
  if (!(await day.nudge(selected.value, direction))) say('Não deu para guardar o acerto agora.');
  nudging.value = false;
}
const hasPlaced = computed(() => Object.keys(day.placed.value).length > 0);
const makerTargetId = computed(
  () => selected.value ?? Object.keys(day.placed.value)[0] ?? day.tray.value[0]?.id ?? null,
);

/** Prepara o Bloco Maker com o kit da missão e o ritmo do plano de ciclo; os diálogos são os do widget do Pomodoro. */
function prepareMaker(taskId: string) {
  if (!pomodoro.isIdle.value && !pomodoro.isBreak.value) {
    return say('Já há um foco em andamento. Encerre-o antes de começar outro bloco.');
  }
  const task = taskStore.tasks.find((t) => String(t._id ?? t.id) === taskId);
  const period = day.plan.value.cycleDay;
  const plan = cyclePlan.value && !cyclePlan.value.over ? cyclePlan.value : null;
  const intensity = period?.intensity ?? plan?.currentIntensity;
  const recovery = period?.recoveryDay ?? plan?.recoveryToday ?? false;
  const suggested = period?.makerMinutes ?? plan?.makerMinutes ?? 90;
  const rhythmNote = makerRhythmNote(intensity, recovery, suggested);
  openMakerBlock(taskId, Array.isArray(task?.kit) ? task.kit : [], suggested, {
    rhythmNote,
    recoveryDay: recovery,
  });
}

function openMaker() {
  if (makerTargetId.value) prepareMaker(makerTargetId.value);
}

const nameOfTask = (taskId: string | null): string => {
  const task = taskStore.tasks.find((t) => String(t._id ?? t.id) === taskId);
  return task?.name ?? (taskId ? 'uma missão' : 'foco livre');
};

const accepts = (index: number) => {
  const chip = day.chips.value.find((c) => c.id === dragging.value);
  const window = day.windows.value[index];
  return !!chip && !!window && canEnter(window, chip);
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Coloca, move ou reordena; o que foi empurrado é avisado e pode ser desfeito. */
function place(chipId: string, index: number, position?: number) {
  const before = { ...day.placed.value };
  const result = day.move(chipId, index, position);
  if (!result) return say('Essa missão não cabe nessa janela.');
  selected.value = null;
  const parts = [
    result.pushed.length &&
      `${plural(result.pushed.length, 'missão passou', 'missões passaram')} adiante`,
    result.returned.length &&
      `${plural(result.returned.length, 'missão voltou', 'missões voltaram')} para a bandeja`,
  ].filter(Boolean);
  if (parts.length)
    say(`${parts.join(' e ')}.`, [{ label: 'Desfazer', run: () => day.replace(before) }]);
}
const onPickWindow = (index: number) => {
  if (selected.value) place(selected.value, index);
};
const sortable = {
  onDrag: (chipId: string | null) => (dragging.value = chipId),
  onDrop: ({ chipId, to, position }: DayDrop) =>
    to === null ? day.unassign(chipId) : place(chipId, to, position),
};
const traySortable = { ...sortable, sort: false };

/** Só muda o prazo de quem venceria hoje ou não tem prazo: quem vence depois continua como está. */
async function sendToTomorrow(ids: string[]) {
  const today = day.date.value;
  const tomorrow = addDays(today, 1);
  const due = ids.filter((id) => {
    const task = taskStore.tasks.find((t) => String(t._id ?? t.id) === id);
    const deadline = deadlineDay(task?.deadline);
    return task && (!deadline || deadline <= today);
  });
  const saved = await Promise.all(
    due.map((id) => taskStore.updateTask(id, { deadline: dayToDeadline(tomorrow) })),
  );
  const moved = saved.filter(Boolean).length;
  const kept = ids.length - due.length;
  say(
    [
      moved && `${plural(moved, 'missão foi', 'missões foram')} para amanhã.`,
      kept &&
        `${plural(kept, 'missão já vence', 'missões já vencem')} depois: o prazo ficou como estava.`,
      due.length > moved && 'Não foi possível mudar o prazo de todas.',
    ]
      .filter(Boolean)
      .join(' '),
  );
}

function reschedule() {
  const before = { placed: { ...day.placed.value }, resumeAt: day.resumeAt.value };
  const { returned } = day.reschedule(minute.value);
  const undo = { label: 'Desfazer', run: () => day.restore(before) };
  const from = clock(day.resumeAt.value!);
  if (!returned.length) return say(`Reorganizado a partir das ${from}.`, [undo]);
  say(
    `A partir das ${from}, ${plural(returned.length, 'missão não cabe', 'missões não cabem')} mais hoje.`,
    [{ label: 'Mandar para amanhã', run: () => void sendToTomorrow(returned) }, undo],
  );
}

function distribute() {
  const left = day.distribute(day.isToday.value ? minute.value : undefined);
  say(
    left
      ? `${left} ${left === 1 ? 'missão não coube' : 'missões não couberam'} hoje.`
      : 'Dia distribuído.',
  );
}

/** A refeição mexe na Alimentação: a placa dos pilares acompanha. */
function refreshPillars(blockId: string) {
  const kind = day.anchors.value.find((a) => a.blockId === blockId)?.kind;
  if (kind === 'meal') void durability.fetchDurability();
}

async function onCompleteAnchor(blockId: string) {
  const anchor = day.anchors.value.find((a) => a.blockId === blockId);
  const touchedDay = day.date.value;
  if (!(await day.completeAnchor(blockId))) return say('Não deu para registrar a âncora agora.');
  refreshPillars(blockId);
  // "Chegar em casa" também dispara o ritual de encerramento (o dia de hoje, com o app aberto)
  if (isHomeAnchor(anchor) && day.isToday.value) {
    anchorPanel.dismiss();
    void closing.show(day.date.value);
    return;
  }
  // depois do evento, uma sugestão só do que fazer primeiro
  const done = day.anchors.value.find((a) => a.blockId === blockId);
  if (done && firstQuestCandidates(done, day.chips.value, day.windows.value).length) {
    anchorPanel.show(blockId);
    return;
  }
  say(`${anchor?.name ?? 'Âncora'}: âncora registrada.`, [
    { label: 'Desfazer', run: () => void onUndoAnchor(blockId, touchedDay) },
  ]);
}

async function onSkipAnchor(blockId: string) {
  const anchor = day.anchors.value.find((a) => a.blockId === blockId);
  const touchedDay = day.date.value;
  if (!(await day.completeAnchor(blockId, true))) return say('Não deu para registrar agora.');
  refreshPillars(blockId);
  // com tarefas presas, o painel fica: elas podem passar para outra âncora
  if (!anchor?.stack.some((task) => !task.concluded)) anchorPanel.dismiss();
  say(`${anchor?.name ?? 'Refeição'}: anotado que você pulou.`, [
    { label: 'Desfazer', run: () => void onUndoAnchor(blockId, touchedDay) },
  ]);
}

async function onUndoAnchor(blockId: string, on = day.date.value) {
  if (!(await day.undoAnchor(blockId, on))) return say('Não deu para desfazer agora.');
  refreshPillars(blockId);
}

function startQuest(taskId: string) {
  anchorPanel.dismiss();
  prepareMaker(taskId);
}

/** O "agora" só existe para hoje: outro dia mostra sempre a linha do tempo. */
const showNow = computed(() => view.value === 'now' && day.isToday.value);
function backToNow() {
  expanded.value = false;
  day.goToday();
  setView('now');
}
const now = computed(() =>
  nowState(
    minute.value,
    day.windows.value,
    day.budget.value?.fixed ?? [],
    day.chips.value,
    day.placed.value,
  ),
);
const dueAnchor = computed(
  () => day.anchors.value.filter((a) => !isAnsweredAnchor(a) && a.end <= minute.value).at(-1) ?? null,
);

watch(
  () => [route?.query?.task, route?.query?.decompose] as const,
  ([q, decompose]) => {
    const taskId = typeof q === 'string' ? q.trim() : '';
    if (!taskId) return;
    selected.value = taskId;
    const isDecompose = decompose === '1';
    say(
      isDecompose
        ? `Missão "${nameOfTask(taskId)}" selecionada — divida em passos menores antes de iniciar.`
        : `Missão "${nameOfTask(taskId)}" selecionada para retomar.`,
    );
  },
  { immediate: true },
);

onMounted(() => {
  uiGuild.setActiveRoom('day');
  startClock();
  void night.load();
  void durability.fetchDurability();
  if (freshStartEnabled.value) {
    void apiGet<{ detected?: boolean; milestoneLabel?: string | null }>(
      `/cognitive/${getUserId()}/fresh-start/status?tzOffsetMinutes=${new Date().getTimezoneOffset()}`,
    )
      .then(async (res) => {
        if (!res?.detected) return;
        freshStartDue.value = true;
        // sem o personagem ainda não dá para saber se há outra ajuda na vez
        await ensureCharacter().catch(() => undefined);
        // a tela da volta já faz isto
        if (!help.value && !comeback.value) {
          say(`🌅 ${res.milestoneLabel || 'Marco de Recomeço'} detectado!`, [
            { label: 'Abrir Ritual', run: () => (freshStartOpen.value = true) },
            { label: 'Por que isto?', run: () => openWhy('fresh-start') },
          ]);
        }
      })
      .catch(() => undefined);
  }
  window.addEventListener('keydown', onEscape);
});
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onEscape);
  if (noticeTimer) clearTimeout(noticeTimer);
  if (clockTimer) clearInterval(clockTimer);
});
</script>

<style scoped>
.day-viewport {
  position: fixed;
  inset: 0;
  overflow: hidden;
  background: #0d0806;
  color: #f3dcaa;
}

/* palco com a proporção da arte (3840×2160), ampliado até cobrir a tela */
.stage {
  --stage-w: max(100vw, calc(100dvh * 3840 / 2161));
  --stage-h: calc(var(--stage-w) * 2161 / 3840);
  position: absolute;
  left: calc((100vw - var(--stage-w)) / 2);
  /* mais chão à mostra que as outras salas: a arte do dia tem o tapete na base, e o teto (vigas) sobra */
  top: max((100dvh - var(--stage-h)) * 0.6, var(--stage-h) * -0.115);
  width: var(--stage-w);
  height: var(--stage-h);
  container-type: size;
}

.bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: fill;
  pointer-events: none;
  user-select: none;
}

.sign {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6cqw;
  padding: 0 0.6cqw;
  box-sizing: border-box;
}

.sign-title {
  flex: 1;
  min-width: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  line-height: 1.05;
  text-align: center;
  white-space: nowrap;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: max(13px, 1.5cqw);
  font-weight: 700;
  color: #f3d27a;
  text-shadow:
    0 1px 0 #2a1204,
    0 0 0.7cqw rgba(0, 0, 0, 0.7);
}

.sign-weekday {
  font-size: 0.62em;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  opacity: 0.9;
}

.arrow {
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  width: max(24px, 2.1cqw);
  height: max(24px, 2.1cqw);
  padding: 0;
  border: 2px solid #3a1c08;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #f2d58a, #b0851f 62%, #6b4a10);
  color: #2e1606;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: max(15px, 1.5cqw);
  font-weight: 700;
  line-height: 1;
  cursor: pointer;
  box-shadow: 0 0.2cqw 0.35cqw rgba(0, 0, 0, 0.55);
  transition:
    transform 0.15s ease,
    filter 0.15s ease;
}
.arrow-icon {
  width: 46%;
  height: 46%;
  fill: none;
  stroke: #2e1606;
  stroke-width: 1.9;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.arrow:hover {
  transform: scale(1.1);
  filter: brightness(1.12);
}
.arrow:focus-visible {
  outline: 2px solid #fde047;
  outline-offset: 2px;
}

/* a linha do tempo toma o que sobra; o aviso fica embaixo, escrito a tinta no pergaminho */
.scroll {
  position: absolute;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  padding: 0.3cqw 0.5cqw;
  color: #3d1f08;
  overflow: hidden;
}
/* ampliada, a linha do tempo toma a janela: a altura é o que dá espaço aos blocos, em qualquer proporção */
.scroll.is-expanded {
  position: fixed;
  z-index: 40;
  top: 72px;
  bottom: 12px;
  left: 50%;
  width: min(1240px, 94vw);
  box-sizing: border-box;
  transform: translateX(-50%);
  padding: 52px 22px 68px;
  border: 4px solid #5a3510;
  border-radius: 16px;
  background: radial-gradient(ellipse at center, #f9e3b2 0%, #e8c282 100%);
  box-shadow:
    inset 0 0 0 2px #c8923a,
    inset 0 0 60px rgba(120, 66, 16, 0.4),
    0 22px 60px rgba(10, 4, 0, 0.75);
}
.cap.is-expanded {
  position: fixed;
  z-index: 41;
  top: 82px;
  left: 50%;
  width: calc(min(1240px, 94vw) - 28px);
  height: 36px;
  transform: translateX(-50%);
}
.cap.is-expanded .expand {
  padding: 4px 12px;
  font-size: 13px;
}
/* a faixa fica sobre o rolo de cima (arte vazia) e, ampliada, no topo do painel */
.cap {
  position: absolute;
  z-index: 31;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.8cqw;
  padding: 0 0.5cqw;
  box-sizing: border-box;
  pointer-events: none;
}
.cap > * {
  pointer-events: auto;
}
.expand {
  flex: none;
  padding: 0.1cqw 0.5cqw;
  border: 1px solid rgba(74, 42, 12, 0.7);
  border-radius: 0.3cqw;
  background: rgba(255, 244, 214, 0.75);
  color: #4a2a0c;
  font: inherit;
  font-size: max(9px, 0.62cqw);
  white-space: nowrap;
  cursor: pointer;
}
.cap-left {
  display: flex;
  flex: none;
  gap: 0.5cqw;
}
/* a letra tem um mínimo e o rolo não: na janela estreita, quem cede é o respiro */
@media (max-width: 1150px) {
  .cap:not(.is-expanded) {
    gap: 4px;
    padding: 0;
  }
  .cap:not(.is-expanded) .cap-left {
    gap: 3px;
  }
  .cap:not(.is-expanded) .expand {
    padding-inline: 3px;
  }
}
.expand:hover {
  background: #fde68a;
}
.scroll :deep(.timeline) {
  flex: 1 1 0;
  height: auto;
  min-height: 0;
}
.empty,
.hint {
  margin: 0;
  font-size: max(11px, 0.85cqw);
  font-style: italic;
  color: #6a4520;
}
.hint {
  min-width: 0;
  overflow: hidden;
  font-size: max(9px, 0.68cqw);
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.hint-link {
  padding: 0;
  border: 0;
  background: none;
  color: #6a3a10;
  font: inherit;
  font-weight: 700;
  text-decoration: underline;
  cursor: pointer;
}

.sheet {
  position: absolute;
  box-sizing: border-box;
  padding: 0;
  color: #3d1f08;
  overflow: hidden;
}
/* o conteúdo ocupa a folha inteira: sem largura, encolhia e encostava à esquerda */
.sheet > * {
  width: 100%;
}

/* o rolo de baixo no "agora": o título à esquerda e as prioridades ao lado, em até duas linhas cada */
.week {
  position: absolute;
  color: #35190a;
  font-size: max(11px, 0.75cqw);
  line-height: 1.15;
}
.week :deep(.week-priorities) {
  display: flex;
  align-items: center;
  gap: 1cqw;
  height: 100%;
  /* a pena do tinteiro cobre o começo do rolo; à direita ainda há papel depois da bandeja */
  margin-right: -2.6cqw;
  padding-left: 1.7cqw;
}
.week :deep(.title) {
  flex: none;
  width: min-content;
}
/* a curta mostra o nome inteiro; a comprida fica com a sobra */
.week :deep(.items) {
  display: grid;
  grid-auto-columns: minmax(min-content, max-content);
  grid-auto-flow: column;
  gap: 0.7cqw;
  min-width: 0;
}
.week :deep(.text) {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.tray {
  position: absolute;
}
.tray.is-expanded {
  position: fixed;
  z-index: 42;
  bottom: 24px;
  left: 50%;
  width: calc(min(1240px, 94vw) - 48px);
  height: 46px;
  transform: translateX(-50%);
  border-top: 2px solid rgba(90, 55, 20, 0.35);
  /* o botão "Foco" flutua no canto: a bandeja começa depois dele */
  padding-left: max(1.2cqw, calc(124px - (100vw - min(1240px, 94vw)) / 2 - 24px));
}
@media (max-height: 820px) {
  .scroll.is-expanded {
    top: 64px;
    bottom: 6px;
    padding: 46px 18px 58px;
  }
  .cap.is-expanded {
    top: 70px;
  }
  .tray.is-expanded {
    bottom: 12px;
    height: 40px;
  }
}

.bench {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.38cqw;
}

.plaque {
  position: relative;
  display: inline-flex;
  flex: 0 0 auto;
  box-sizing: border-box;
  align-items: center;
  justify-content: center;
  width: auto;
  min-width: 5.4cqw;
  height: 100%;
  padding: 0 0.85cqw;
  border: 0;
  background: none;
  color: #3d1700;
  font-family: 'IM Fell English SC', var(--font-guild-title, 'Cinzel', serif);
  font-size: max(9.5px, 0.76cqw);
  letter-spacing: -0.01em;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  filter: drop-shadow(0 0.22cqw 0.2cqw rgba(30, 8, 0, 0.7));
  transition:
    transform 0.18s ease,
    filter 0.18s ease;
}
.plaque::before {
  content: '';
  position: absolute;
  inset: 0;
  background: url('/imagens/library/plaque.webp') center / 100% 100% no-repeat;
}
.plaque-text {
  position: relative;
  z-index: 1;
  text-shadow: 0 1px 0 rgba(255, 228, 150, 0.85);
}
.plaque:hover:not(:disabled),
.plaque:focus-visible {
  transform: translateY(-8%);
  filter: brightness(1.1) drop-shadow(0 0.45cqw 0.35cqw rgba(30, 8, 0, 0.65));
}
.plaque:disabled {
  opacity: 0.55;
  cursor: default;
}

.notice {
  position: absolute;
  left: 50%;
  top: 83%;
  transform: translateX(-50%);
  margin: 0;
  padding: 0.3cqw 1cqw;
  border-radius: 0.4cqw;
  background: rgba(30, 12, 4, 0.9);
  color: #f3dcaa;
  font-size: max(11px, 0.9cqw);
  z-index: 2300;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.3rem 0.8rem;
  width: max-content;
  max-width: calc(100vw - 24px);
  box-sizing: border-box;
}
/* no celular, acima dos botões flutuantes */
/* no celular, acima do botão preso e da barra de baixo */
html.is-phone .notice {
  position: fixed;
  top: auto;
  bottom: calc(var(--phone-bar) + 72px);
  width: calc(100vw - 28px);
  max-width: 460px;
  padding: 10px 14px;
  border-radius: 8px;
  font-size: 0.9rem;
}

html.is-phone .notice-action {
  min-height: 44px;
  padding: 4px 12px;
}

.notice-action {
  border: 1px solid #c8923a;
  border-radius: 0.3rem;
  background: none;
  color: #fde68a;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
</style>
