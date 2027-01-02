<!-- Contrato tátil mobile: canhoto lateral para swipe-to-move, selo de cera SVG com fitas duplas em V,
     ações rápidas alinhadas ao título (Iniciar Foco / Concluir / ⋮) e ações de hábito em `.row-actions`. -->
<template>
  <div
    class="task-swipe-shell"
    :class="{ 'is-swiping': swiping, 'is-done': done }"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerCancel"
  >
    <div v-if="canSwipe" class="swipe-underlay" aria-hidden="true">
      <div
        v-if="leftAction"
        class="swipe-pane is-left"
        :class="[`is-${leftAction.tone}`, { 'is-armed': armedSide === 'left' }]"
      >
        <PhoneIcon :name="paneIcon(leftAction.tone)" :size="20" tone="light" />
        <strong>{{ leftAction.label }}</strong>
        <small>({{ leftAction.sub }})</small>
      </div>
      <div
        v-if="rightAction"
        class="swipe-pane is-right"
        :class="[`is-${rightAction.tone}`, { 'is-armed': armedSide === 'right' }]"
      >
        <PhoneIcon :name="paneIcon(rightAction.tone)" :size="20" tone="light" />
        <strong>{{ rightAction.label }}</strong>
        <small>({{ rightAction.sub }})</small>
      </div>
    </div>

    <article
      class="ph-card task-row"
      :class="{
        'is-done': done,
        'is-swiping': swiping,
        'is-featured': featured,
      }"
      :style="swipeStyle"
      :data-task-id="task._id ?? task.id"
    >
      <template v-if="featured">
        <PhoneHallFiligree
          v-for="corner in ['is-tl', 'is-tr', 'is-bl', 'is-br']"
          :key="corner"
          kind="book-corner"
          class="row-corner"
          :class="corner"
        />
      </template>
      <div class="row-main">
        <button
          type="button"
          class="row-open"
          :class="{ 'has-menu': !habit && canSwipe, 'has-habit-play': habit && canSwipe }"
          @click="onOpenClick"
        >
          <PhoneTaskSeal :label="seal" :seal-class="sealClass" :tone="ribbonTone" />
          <span class="ph-card-text">
            <span class="ph-card-title">{{ task.name }}</span>
            <span class="ph-card-meta">
              <span :class="{ 'is-late': late }">{{
                paused ? 'Em pausa' : (goal ?? stateText(task))
              }}</span>
              <template v-for="part in details" :key="part"> · {{ part }}</template>
            </span>
          </span>
          <span v-if="!featured && (habit || !canSwipe)" class="row-chevron" aria-hidden="true">›</span>
        </button>

        <button
          v-if="habit && canSwipe"
          type="button"
          class="row-play is-habit-play"
          data-tour="focar"
          :aria-label="`Começar foco em ${task.name}`"
          title="Começar foco"
          @click.stop="playTask(task)"
        >
          <PhoneIcon name="play" :size="15" tone="light" />
        </button>

        <PhoneFocusBanner
          v-if="featured && !habit && canSwipe"
          class="row-play row-banner"
          data-tour="focar"
          :aria-label="`Começar foco em ${task.name}`"
          @click.stop="playTask(task)"
        >
          Iniciar Foco
        </PhoneFocusBanner>

        <button
          v-if="!habit && canSwipe"
          type="button"
          class="row-more-btn"
          data-tour="mover"
          aria-label="Mover contrato de coluna"
          :aria-expanded="menuOpen"
          @click.stop="menuOpen = !menuOpen"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="8" cy="3.2" r="1.4" fill="currentColor" />
            <circle cx="8" cy="8" r="1.4" fill="currentColor" />
            <circle cx="8" cy="12.8" r="1.4" fill="currentColor" />
          </svg>
        </button>

        <div v-if="menuOpen && !done" class="row-move-tray" role="menu" aria-label="Mover contrato">
          <button
            v-if="effectiveStatus === 'todo'"
            type="button"
            role="menuitem"
            class="move-opt is-doing"
            data-move-to="doing"
            @click.stop="onMove('doing')"
          >
            <PhoneIcon name="focus" :size="14" tone="amber" /><span>Em combate</span>
          </button>
          <button
            v-if="effectiveStatus === 'doing'"
            type="button"
            role="menuitem"
            class="move-opt is-todo"
            data-move-to="todo"
            @click.stop="onMove('todo')"
          >
            <PhoneIcon name="mural" :size="14" tone="amber" /><span>Voltar p/ Contratos</span>
          </button>
          <button
            type="button"
            role="menuitem"
            class="move-opt is-done"
            data-move-to="done"
            @click.stop="onMove('done')"
          >
            <svg viewBox="0 0 16 16" class="cta-check" aria-hidden="true">
              <path
                d="m3.2 8.2 3.1 3.1 6.5-6.6"
                fill="none"
                stroke="currentColor"
                stroke-width="2.2"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
            <span>Cumprida</span>
          </button>
          <StudyTaskButton :task="task" role="menuitem" class="move-opt" @click.stop
            >Estudar</StudyTaskButton
          >
          <button type="button" role="menuitem" class="move-opt" @click.stop="openFromMenu">
            <span>Abrir detalhes</span>
          </button>
        </div>

        <div v-if="habit && !done" class="row-actions">
          <button v-if="paused" type="button" class="row-btn" :disabled="isLoading" @click="resume">
            Retomar
          </button>
          <template v-else>
            <button type="button" class="row-btn is-main" :disabled="isLoading" @click="complete">
              ✓ Feito
            </button>
            <button type="button" class="row-btn" :disabled="isLoading" @click="skip">Pular</button>
          </template>
        </div>
        <div v-if="waiting" class="row-actions">
          <button type="button" class="row-btn" @click="arrived">Chegou</button>
        </div>
        <div v-else-if="startHelp" class="row-actions">
          <button type="button" class="row-btn" @click="openStart">
            {{ startHelp.status === 'asking' ? 'Ajudou a começar?' : 'Difícil começar?' }}
          </button>
        </div>
      </div>
    </article>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import PhoneIcon from '~/components/phone/PhoneIcon.vue';
import StudyTaskButton from '~/features/academy/components/StudyTaskButton.vue';
import PhoneFocusBanner from '~/features/hall/components/PhoneFocusBanner.vue';
import PhoneHallFiligree from '~/features/hall/components/PhoneHallFiligree.vue';
import PhoneTaskSeal from '~/features/tasks/components/phone/PhoneTaskSeal.vue';
import { playTask } from '~/composables/usePlayTask';
import { isTaskLate } from '~/features/tasks/composables/cardAccents';
import {
  getEffectiveStatus,
  isHabitTask,
  type KanbanColumnStatus,
} from '~/features/tasks/composables/kanbanRules';
import { dueText, stateText, minutesText } from '~/features/tasks/composables/taskRow';
import { useHabitCard } from '~/features/tasks/composables/useHabitCard';
import { usePhoneCardSwipe } from '~/features/tasks/composables/usePhoneCardSwipe';
import { shortRepeatLabel } from '~/composables/utils/repeat';
import { goalStatus, streakUnit } from '~/composables/utils/habitRule';
import { priorityBucket } from '~/composables/utils/taskFilters';
import { notify } from '~/composables/ui/useNotice';
import { isWaiting } from '~/composables/utils/waiting';
import { todayKey } from '~/composables/utils/dayKeys';
import { isTaskDone } from '~/composables/utils/taskDates';
import { useStartHelps } from '~/features/mirror/composables/useStartHelps';
import { useTaskStore } from '~/stores/task';
import type { TaskLike } from '~/models/Task';
import type { Project } from '~/models/Project';

const props = withDefaults(
  defineProps<{
    task: TaskLike;
    projects: Project[];
    /** o primeiro da fila: tábua escura com o foco à mão; os outros são só selo, nome e prazo */
    featured?: boolean;
  }>(),
  { featured: false },
);
const emit = defineEmits<{
  open: [];
  move: [toStatus: KanbanColumnStatus];
  'swipe-target': [toStatus: KanbanColumnStatus | null];
  'habit-complete': [id: string];
  'habit-skip': [id: string];
}>();

const { helpOf, request: requestStart } = useStartHelps();
const startHelp = computed(() => helpOf(props.task));
const taskStore = useTaskStore();
const menuOpen = ref(false);
const done = computed(() => isTaskDone(props.task));
const habit = computed(() => isHabitTask(props.task));
const paused = computed(() => habit.value && props.task.shelf === 'paused' && !done.value);
const goal = computed(() => (done.value ? null : goalStatus(props.task, todayKey())));
const waiting = computed(() => isWaiting(props.task));
const late = computed(() => !paused.value && isTaskLate(props.task));
const effectiveStatus = computed<KanbanColumnStatus>(() => getEffectiveStatus(props.task));
const canSwipe = computed(() => !done.value && !paused.value && !waiting.value);

const {
  offsetX,
  swiping,
  leftAction,
  rightAction,
  armedSide,
  consumeClickSuppression,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
} = usePhoneCardSwipe({
  status: effectiveStatus,
  enabled: canSwipe,
  onCommit: (to) => onMove(to),
  onTargetChange: (to) => emit('swipe-target', to),
});
const swipeStyle = computed(() =>
  offsetX.value ? { transform: `translate3d(${offsetX.value}px, 0, 0)` } : undefined,
);
const paneIcon = (tone: KanbanColumnStatus) =>
  tone === 'doing' ? ('focus' as const) : tone === 'todo' ? ('mural' as const) : ('sparkles' as const);

const onOpenClick = () => {
  if (!consumeClickSuppression()) emit('open');
};
const onMove = (to: KanbanColumnStatus) => {
  menuOpen.value = false;
  emit('move', to);
};
const openFromMenu = () => {
  menuOpen.value = false;
  emit('open');
};
const openStart = () => {
  requestStart(props.task);
  emit('open');
};
async function arrived() {
  try {
    await taskStore.endWaiting(id());
    notify('De volta ao mural, valendo de novo.', 'success');
  } catch {
    notify('Não foi possível tirar da espera agora. Tente de novo.', 'error');
  }
}

const seal = computed(() => (done.value ? '✓' : `P${Number(props.task.priority) || 1}`));
const soon = computed(
  () => !done.value && !paused.value && !late.value && ['Hoje', 'Amanhã'].includes(dueText(props.task)),
);
const sealClass = computed(() =>
  done.value
    ? 'is-green'
    : priorityBucket(props.task.priority) === 'high'
      ? 'is-red'
      : soon.value
        ? 'is-amber'
        : '',
);
const ribbonTone = computed<'done' | 'late' | 'soon' | 'future'>(() =>
  done.value
    ? 'done'
    : late.value || priorityBucket(props.task.priority) === 'high'
      ? 'late'
      : soon.value || priorityBucket(props.task.priority) === 'medium'
        ? 'soon'
        : 'future',
);

const details = computed(() => {
  const parts: string[] = [];
  if (props.task.repeat) parts.push(shortRepeatLabel(props.task.repeat));
  const minutes = minutesText(props.task.pertExpectedMinutes);
  if (minutes) parts.push(minutes);
  const steps = Array.isArray(props.task.checklist) ? props.task.checklist : [];
  if (steps.length)
    parts.push(
      `${steps.filter((s) => typeof s === 'object' && s?.completed).length}/${steps.length} passos`,
    );
  if (habit.value) {
    const streak =
      Number(taskStore.getHabitSummary(props.task.parentRecurringId ?? '')?.currentStreak) || 0;
    if (streak > 0) parts.push(`🔥 ${streak}${streakUnit(props.task.recurringRule)}`);
  }
  return parts;
});

const id = () => String(props.task._id ?? props.task.id);
const { isLoading, complete, skip, resume } = useHabitCard(id, {
  onComplete: () => emit('habit-complete', id()),
  onSkip: () => emit('habit-skip', id()),
});
</script>

<style scoped>
.task-swipe-shell {
  position: relative;
  padding-top: 5px;
  margin-top: -2px;
  margin-bottom: 11px;
  border-radius: 6px;
  overflow: hidden;
  touch-action: pan-y;
}
.task-swipe-shell.is-done {
  opacity: 0.88;
}
.swipe-underlay {
  position: absolute;
  inset: 6px 1px 2px 1px;
  display: flex;
  justify-content: space-between;
  border-radius: 6px;
  overflow: hidden;
  background: #231107;
  pointer-events: none;
}
.swipe-pane {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  width: 122px;
  padding: 6px 8px;
  color: #fff6dc;
  text-align: center;
  opacity: 0.78;
  transition:
    opacity 0.14s ease,
    filter 0.14s ease;
}
.swipe-pane strong {
  font:
    700 0.76rem/1.1 Georgia,
    'Times New Roman',
    serif;
  letter-spacing: 0.04em;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.75);
}
.swipe-pane small {
  font: 500 0.69rem/1.15 var(--font-guild-body);
  opacity: 0.94;
}
.swipe-pane.is-doing {
  border: 1.5px solid rgba(255, 224, 136, 0.78);
  background: linear-gradient(180deg, #bf842a 0%, #6d400e 100%);
  box-shadow: inset 0 0 18px rgba(255, 212, 108, 0.38);
}
.swipe-pane.is-done {
  border: 1.5px solid rgba(154, 232, 182, 0.68);
  background: linear-gradient(180deg, #3c8a56 0%, #194d2c 100%);
  box-shadow: inset 0 0 18px rgba(132, 232, 174, 0.28);
}
.swipe-pane.is-todo {
  border: 1.5px solid rgba(214, 168, 92, 0.58);
  background: linear-gradient(180deg, #7d4c24 0%, #44230d 100%);
}
.swipe-pane.is-armed {
  opacity: 1;
  filter: brightness(1.16);
}

.task-row {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: stretch;
  gap: 0;
  margin-bottom: 0;
  padding: 0;
  overflow: visible;
  border: 1.5px solid #9d7440;
  border-radius: 5px 7px 6px 5px;
  background:
    radial-gradient(ellipse at 14% 8%, rgba(255, 251, 238, 0.78), transparent 50%),
    radial-gradient(ellipse at 88% 96%, rgba(128, 78, 28, 0.28), transparent 56%),
    repeating-linear-gradient(0deg, rgba(112, 74, 28, 0.025) 0 1px, transparent 1px 4px),
    linear-gradient(180deg, #f4e8cd 0%, #e2cba0 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 252, 242, 0.92),
    inset 0 0 22px rgba(118, 70, 22, 0.22),
    0 3px 0 #1c0c04,
    0 7px 14px rgba(0, 0, 0, 0.5);
  transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
}
.task-row::before {
  content: '';
  position: absolute;
  inset: 3px;
  border: 1px solid rgba(146, 104, 48, 0.24);
  border-radius: 3px;
  pointer-events: none;
}
.task-row.is-swiping {
  transition: none;
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.56);
}

.row-main {
  position: relative;
  flex: 1;
  min-width: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
}
.row-open {
  flex: 1 1 100%;
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr);
  align-items: start;
  gap: 10px;
  width: 100%;
  padding: 9px 11px 4px 9px;
  text-align: left;
}
.row-open.has-habit-play .ph-card-text {
  padding-right: 44px;
}
.row-main :deep(.ph-card-title) {
  color: #1a0d04;
  font: 700 0.93rem/1.26 var(--font-guild-body);
}
.row-main :deep(.ph-card-meta) {
  margin-top: 4px;
  color: #533619;
  font: 500 0.77rem/1.32 var(--font-guild-body);
}

.cta-check {
  flex: none;
  width: 14px;
  height: 14px;
}

.row-more-btn {
  flex: none;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 1.5px solid #a47b45;
  border-radius: 6px;
  background: linear-gradient(180deg, #f7ebd2 0%, #dec79b 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 252, 244, 0.88),
    0 2px 0 rgba(88, 54, 20, 0.5);
  color: #4a2b10;
}
.row-more-btn svg {
  width: 16px;
  height: 16px;
}
.row-play.is-habit-play {
  position: absolute;
  top: 12px;
  right: 10px;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border: 1.5px solid #d9a44a;
  border-radius: 50%;
  background: radial-gradient(circle at 38% 30%, #d43426 0%, #86140b 75%);
  box-shadow:
    inset 0 1.5px 3px rgba(255, 236, 204, 0.4),
    0 2px 6px rgba(20, 6, 2, 0.42);
  color: #ffefc4;
}

.row-move-tray {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  width: 100%;
  padding: 7px 10px 9px;
  border-top: 1px solid rgba(132, 92, 44, 0.35);
  background: rgba(58, 30, 12, 0.14);
}
.move-opt {
  flex: 1 1 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 44px;
  padding: 4px 9px;
  border: 1px solid #966a38;
  border-radius: 6px;
  background: linear-gradient(180deg, #4b2b15 0%, #2c160a 100%);
  color: #fae5b2;
  font: 600 0.75rem/1.15 var(--font-guild-body);
  white-space: nowrap;
}
.move-opt.is-done {
  border-color: #7eb88c;
  background: linear-gradient(180deg, #256e40 0%, #154527 100%);
  color: #eefbf0;
}
.move-opt.is-doing {
  border-color: #e4b45c;
  background: linear-gradient(180deg, #8e5618 0%, #5c320b 100%);
  color: #fff2cf;
}

.row-open:focus-visible,
.row-play:focus-visible,
.row-more-btn:focus-visible,
.move-opt:focus-visible,
.row-btn:focus-visible {
  outline: 3px solid #b0451f;
  outline-offset: -2px;
}
.row-actions {
  display: flex;
  gap: 8px;
  width: 100%;
  padding: 0 10px 10px 63px;
}
.row-btn {
  flex: 1;
  min-height: 44px;
  border: 1.5px solid #7b5433;
  border-radius: 7px;
  color: #3b220f;
  font: 600 0.88rem var(--font-guild-body);
}
.row-btn.is-main {
  border-color: #1f6b40;
  background: #1f6b40;
  color: #fff3dd;
}
.row-btn:disabled {
  opacity: 0.55;
}

/* o primeiro contrato da fila: tábua escura com cantos de latão, como a missão em destaque do Saguão */
.task-row.is-featured {
  border-color: #c99c52;
  background:
    radial-gradient(ellipse at 50% 0%, rgba(255, 212, 134, 0.18) 0%, transparent 58%),
    linear-gradient(180deg, rgba(34, 15, 6, 0.5) 0%, rgba(16, 7, 3, 0.66) 100%),
    url(/imagens/phone/plank.webp) center top / 100% 180px repeat-y;
}
.row-corner {
  position: absolute;
  z-index: 2;
  width: 18px !important;
  height: 18px !important;
  pointer-events: none;
}
.row-corner.is-tl {
  top: -1px;
  left: -1px;
}
.row-corner.is-tr {
  top: -1px;
  right: -1px;
  transform: scaleX(-1);
}
.row-corner.is-bl {
  bottom: -1px;
  left: -1px;
  transform: scaleY(-1);
}
.row-corner.is-br {
  right: -1px;
  bottom: -1px;
  transform: scale(-1);
}
.is-featured .row-open {
  padding: 14px 14px 6px;
}
.is-featured .row-main :deep(.ph-card-title) {
  color: #fff3d8;
  font:
    700 1.05rem/1.28 Georgia,
    'Times New Roman',
    serif;
}
.is-featured .row-main :deep(.ph-card-meta) {
  color: #d7bc8e;
}
.is-featured .row-banner {
  margin: 6px auto 2px;
}
/* o foco é a ação da tábua; concluir fica discreto, para não disputar com ele */
.is-featured .row-main :deep(.ph-card-title) {
  -webkit-line-clamp: 3;
}

/* tira enxuta, como "A seguir no mural" do Saguão */
.task-row:not(.is-featured) .row-open {
  grid-template-columns: 44px minmax(0, 1fr) 14px;
  align-items: center;
  padding: 9px 11px 9px 9px;
}
.row-chevron {
  color: #6b4721;
  font-size: 1.3rem;
  line-height: 1;
}
/* mover de coluna sem deslizar: três pontos em toda linha que pode mudar de coluna */
.task-row .row-open.has-menu {
  grid-template-columns: 44px minmax(0, 1fr);
  padding-right: 46px;
}
.task-row:not(.is-featured) .row-more-btn {
  position: absolute;
  top: 4px;
  right: 2px;
  width: 44px;
  height: 48px;
  border: 0;
  background: none;
  box-shadow: none;
  color: #6b4721;
}
.is-featured .row-more-btn {
  position: absolute;
  top: 8px;
  right: 2px;
  width: 44px;
  height: 44px;
  border: 0;
  background: none;
  box-shadow: none;
  color: #e5cfa4;
}
</style>
