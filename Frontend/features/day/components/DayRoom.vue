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
        :style="rectStyle(expanded ? DAY_TIMELINE_EXPANDED : DAY_RECTS.scroll)"
        aria-label="Linha do tempo do dia"
      >
        <p v-if="!day.budget.value" class="empty">Lendo a rotina do dia…</p>
        <DayNow
          v-else-if="showNow"
          :state="now"
          :due="dueAnchor"
          @start="startQuest"
          @happened="onCompleteAnchor"
          @full-day="setView('day')"
          @close-day="closing.show(day.date.value)"
        />
        <template v-else>
          <DayTimeline
            :budget="day.budget.value"
            :anchors="day.anchors.value"
            :chips-in="day.chipsIn"
            :used="day.used"
            :selected="selected"
            :drag-over="dragOver"
            :wide="expanded"
            @drop-chip="onDropChip"
            @pick-window="onPickWindow"
            @unassign="day.unassign"
            @complete-anchor="onCompleteAnchor"
            @open-anchor="anchorPanel.show"
            @drag-over="(i) => (dragOver = i)"
          />
        </template>
      </section>

      <!-- faixa no rolo de cima: a legenda e o botão ficam fora do pergaminho, que é só da linha do tempo -->
      <div
        v-if="!showNow"
        class="cap"
        :class="{ 'is-expanded': expanded }"
        :style="rectStyle(expanded ? DAY_TIMELINE_CAP_EXPANDED : DAY_TIMELINE_CAP)"
      >
        <div class="cap-left">
          <button type="button" class="expand" @click="backToNow">← Agora</button>
          <button v-if="hasPlaced" type="button" class="expand" @click="day.clearDay">Limpar</button>
        </div>
        <p v-if="day.budget.value && !day.budget.value.hasRoutine" class="hint">
          <button type="button" class="hint-link" @click="routine.show()">
            Sem rotina: o dia vai das 7h às 23h. Cadastrar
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

      <!-- folha presa à direita: o orçamento -->
      <aside class="sheet" :style="rectStyle(DAY_RECTS.sheet)" aria-label="Orçamento do dia">
        <DayBudgetSheet
          :budget="day.budget.value"
          :planned="day.planned.value"
          :overcommit="day.overcommit.value"
        />
      </aside>

      <!-- placa dos medalhões: os pilares da Durabilidade -->
      <DayDurabilityHud :style="rectStyle(DAY_RECTS.gems)" />

      <!-- rolo de baixo: a bandeja de fichas -->
      <DayTray
        v-if="!showNow"
        class="tray"
        :style="rectStyle(DAY_RECTS.tray)"
        :chips="day.tray.value"
        :selected="selected"
        @select="toggleSelected"
      />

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
      </nav>
      <p v-if="notice" class="notice" role="status">{{ notice }}</p>
    </div>

    <!-- Celular e telas estreitas: as janelas do dia em lista vertical -->
    <DayMobile
      v-else-if="layoutMode === 'mobile'"
      :day="day"
      :title="title"
      :selected="selected"
      @select="toggleSelected"
      @pick-window="onPickWindow"
      @complete-anchor="onCompleteAnchor"
      @distribute="distribute"
      @close-day="closing.show(day.date.value)"
      @open-anchor="anchorPanel.show"
      @edit-routine="routine.show()"
      @back="goBack"
    />

    <DayClosing />
    <AnchorPanel
      :day="day.date.value"
      :anchors="day.anchors.value"
      :chips="day.chips.value"
      :windows="day.windows.value"
      :tasks="openTasks"
      @happened="onCompleteAnchor"
      @start="startQuest"
    />
    <RoutineEditor :day="day.date.value" />

    <MakerBlockDialog
      v-model:duration="maker.durationMin.value"
      v-model:intention="maker.intention.value"
      v-model:first-touch="maker.firstTouch.value"
      :phase="maker.phase.value"
      :kit="maker.kitItems.value"
      :warmup-remaining="maker.warmupRemaining.value"
      @next="maker.beginWarmup()"
      @launch="maker.launchMaker()"
      @cancel="maker.cancelSetup()"
    />
    <MakerCooldownDialog
      :open="maker.phase.value === 'cooldown'"
      :remaining="maker.cooldownRemaining.value"
      @submit="maker.finishCooldown($event)"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useUiGuildStore } from '~/stores/uiGuild';
import { useDay } from '~/features/day/composables/useDay';
import { useDayClosing } from '~/features/day/composables/useDayClosing';
import { isHomeAnchor } from '~/composables/utils/dayClosing';
import {
  DAY_BG_URL,
  DAY_RECTS,
  DAY_TIMELINE_CAP,
  DAY_TIMELINE_CAP_EXPANDED,
  DAY_TIMELINE_EXPANDED,
  rectStyle,
} from '~/features/day/composables/useDayScene';
import { isCompactCalendar } from '~/features/calendar/composables/useCalendarScene';
import { dayToDate } from '~/composables/utils/dayKeys';
import DayTimeline from '~/features/day/components/DayTimeline.vue';
import DayNow from '~/features/day/components/DayNow.vue';
import { nowState } from '~/composables/utils/dayNow';
import DayBudgetSheet from '~/features/day/components/DayBudgetSheet.vue';
import DayTray from '~/features/day/components/DayTray.vue';
import DayMobile from '~/features/day/components/DayMobile.vue';
import DayProps from '~/features/day/components/DayProps.vue';
import DayLights from '~/features/day/components/DayLights.vue';
import DayFlames from '~/features/day/components/DayFlames.vue';
import DayGears from '~/features/day/components/DayGears.vue';
import DayClosing from '~/features/day/components/DayClosing.vue';
import AnchorPanel from '~/features/day/components/AnchorPanel.vue';
import { useAnchorPanel } from '~/features/day/composables/useAnchorPanel';
import { firstQuestCandidates } from '~/composables/utils/anchorStack';
import { useTaskStore } from '~/stores/task';
import RoutineEditor from '~/features/day/components/RoutineEditor.vue';
import { useRoutineEditor } from '~/features/day/composables/useRoutineEditor';
import DayDurabilityHud from '~/features/day/components/DayDurabilityHud.vue';
import MakerBlockDialog from '~/features/pomodoro/components/MakerBlockDialog.vue';
import MakerCooldownDialog from '~/features/pomodoro/components/MakerCooldownDialog.vue';
import { useDurability } from '~/composables/useDurability';
import { useMakerBlock } from '~/features/pomodoro/composables/useMakerBlock';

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
  clockTimer = setInterval(tick, 30_000);
}

const router = useRouter();
const uiGuild = useUiGuildStore();
const day = useDay();
const closing = useDayClosing();
const routine = useRoutineEditor();
watch(routine.version, () => void day.load());
const anchorPanel = useAnchorPanel();
watch(anchorPanel.version, () => void day.load());
const taskStore = useTaskStore();
/** O que se pode prender a uma âncora: tarefas abertas e fora da estante. */
const openTasks = computed(() =>
  taskStore.tasks
    .filter((t: any) => !t.isConcluded && !t.shelf)
    .map((t: any) => ({ id: String(t._id ?? t.id), name: String(t.name ?? '') })),
);
const durability = useDurability();
const maker = useMakerBlock();

/** Só decidido no cliente (nulo no servidor), para o HTML do servidor não divergir do da hidratação. */
const layoutMode = ref<'scene' | 'mobile' | null>(null);
const checkLayout = () =>
  (layoutMode.value = isCompactCalendar(window.innerWidth, window.innerHeight) ? 'mobile' : 'scene');

const title = computed(() => {
  const text = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(dayToDate(day.date.value));
  return text.charAt(0).toUpperCase() + text.slice(1);
});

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
const dragOver = ref<number | null>(null);
const notice = ref('');
let noticeTimer: ReturnType<typeof setTimeout> | null = null;
const say = (text: string) => {
  notice.value = text;
  if (noticeTimer) clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => (notice.value = ''), 3500);
};

const toggleSelected = (id: string) => (selected.value = selected.value === id ? null : id);
const hasPlaced = computed(() => Object.keys(day.placed.value).length > 0);
const makerTargetId = computed(
  () => selected.value ?? Object.keys(day.placed.value)[0] ?? day.tray.value[0]?.id ?? null,
);

function openMaker() {
  if (!makerTargetId.value) return;
  maker.openForTask(makerTargetId.value);
}

function place(chipId: string, index: number) {
  dragOver.value = null;
  if (day.assign(chipId, index)) {
    selected.value = null;
    return;
  }
  say('Essa missão não cabe nessa janela.');
}
const onDropChip = (chipId: string, index: number) => place(chipId, index);
const onPickWindow = (index: number) => {
  if (selected.value) place(selected.value, index);
};

function distribute() {
  const left = day.distribute();
  say(
    left
      ? `${left} ${left === 1 ? 'missão não coube' : 'missões não couberam'} hoje.`
      : 'Dia distribuído.',
  );
}

async function onCompleteAnchor(blockId: string) {
  const anchor = day.anchors.value.find((a) => a.blockId === blockId);
  if (!(await day.completeAnchor(blockId))) return say('Não deu para registrar a âncora agora.');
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
  }
}

function startQuest(taskId: string) {
  anchorPanel.dismiss();
  maker.openForTask(taskId);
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
  () => day.anchors.value.filter((a) => a.status !== 'done' && a.end <= minute.value).at(-1) ?? null,
);

const goBack = () => void router.push('/');

onMounted(() => {
  uiGuild.setActiveRoom('day');
  checkLayout();
  startClock();
  void durability.fetchDurability();
  window.addEventListener('resize', checkLayout);
  window.addEventListener('keydown', onEscape);
});
onBeforeUnmount(() => {
  window.removeEventListener('resize', checkLayout);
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
.scroll.is-expanded {
  z-index: 30;
  padding: 2.4cqw 1.4cqw 1.1cqw;
  border: 0.2cqw solid #6a4520;
  border-radius: 0.6cqw;
  background: radial-gradient(ellipse at center, #f7dfae 0%, #ecc98a 100%);
  box-shadow: 0 1cqw 3cqw rgba(10, 4, 0, 0.7);
}
.scroll.is-expanded :deep(.timeline) {
  font-size: max(13px, 1cqw);
}
/* a faixa fica sobre o rolo de cima (arte vazia) e, ampliada, no topo do painel */
.cap {
  position: absolute;
  z-index: 31;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 1cqw;
  box-sizing: border-box;
  pointer-events: none;
}
.cap > * {
  pointer-events: auto;
}
.expand {
  position: absolute;
  right: 1cqw;
  top: 50%;
  transform: translateY(-50%);
  padding: 0.1cqw 0.5cqw;
  border: 1px solid rgba(74, 42, 12, 0.7);
  border-radius: 0.3cqw;
  background: rgba(255, 244, 214, 0.75);
  color: #4a2a0c;
  font: inherit;
  font-size: max(9px, 0.62cqw);
  cursor: pointer;
}
.cap-left {
  position: absolute;
  left: 1cqw;
  top: 50%;
  display: flex;
  gap: 0.5cqw;
  transform: translateY(-50%);
}
.cap-left .expand {
  position: static;
  transform: none;
  white-space: nowrap;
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
  text-align: center;
  font-size: max(9px, 0.68cqw);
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

.tray {
  position: absolute;
}

.bench {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: space-around;
}

.plaque {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 31%;
  height: 100%;
  padding: 0 7%;
  border: 0;
  background: none;
  color: #3d1700;
  font-family: 'IM Fell English SC', var(--font-guild-title, 'Cinzel', serif);
  font-size: max(10px, 0.82cqw);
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
}
</style>
