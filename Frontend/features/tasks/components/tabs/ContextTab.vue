<template>
  <div class="context-tab">
    <h1 class="context-title text-center py-1">Contexto</h1>

    <div class="context-badges" aria-label="Identidade da tarefa">
      <span class="badge-pill badge-kind">
        {{ isUpkeep ? `🔨 Manutenção · Pilar ${pillarLabel}` : '⚔️ Missão de progresso' }}
      </span>
      <span v-if="habitFrequencyLabel" class="badge-pill badge-habit">
        🔄 Hábito {{ habitFrequencyLabel }}
      </span>
      <span v-if="task?.repeat" class="badge-pill badge-habit">🔁 {{ repeatLabel(task.repeat) }}</span>
      <span v-if="task?.prevention" class="badge-pill badge-prevention"> 🛡️ Prevenção </span>
    </div>

    <!-- no celular, esta caixa fica logo na abertura do contrato -->
    <TaskWaitingBox v-if="task && !isPhone" :task="task" />

    <section class="context-grid" aria-label="Resumo de contexto">
      <article class="info-card">
        <div class="card-eyebrow">🧭 Origem</div>
        <div class="card-value">{{ projectLabel || 'Sem projeto' }}</div>
        <div class="card-meta">{{ originMeta }}</div>
      </article>

      <article class="info-card">
        <div class="card-eyebrow">⏳ Prazo</div>
        <div class="card-value" :class="{ 'is-warning': isDeadlineUrgent }">
          {{ deadlineStatusLabel }}
        </div>
        <div class="card-meta">{{ deadlineMetaLabel }}</div>
      </article>

      <article class="info-card">
        <div class="card-eyebrow">🍅 Esforço</div>
        <div class="card-value">{{ effortPrimaryLabel }}</div>
        <div class="card-meta">{{ effortMetaLabel }}</div>
      </article>

      <article class="info-card">
        <div class="card-eyebrow">✓ Checklist</div>
        <div class="card-value">{{ checklistPrimaryLabel }}</div>
        <div v-if="checklistStats.total > 0" class="mini-progress" aria-hidden="true">
          <div
            class="mini-progress__fill"
            :class="{ 'is-done': checklistStats.percent === 100 }"
            :style="{ width: `${checklistStats.percent}%` }"
          />
        </div>
        <div v-else class="card-meta">Sem passos ainda</div>
      </article>
    </section>

    <section
      v-if="contribution"
      class="info-card"
      aria-label="Contribuição para o objetivo"
      data-testid="value-contribution"
    >
      <ValueContributionIndicator :xp="contribution.weight" :total-xp="contribution.totalWeight" />
      <div class="card-meta">
        Peso pela prioridade e dificuldade, entre
        {{ contribution.taskCount === 1 ? 'a única missão' : `as ${contribution.taskCount} missões` }}
        do projeto
      </div>
    </section>

    <section v-if="criteriaText" class="criteria-callout" aria-label="Critério de sucesso">
      <span class="criteria-label">🎯 Pronto quando:</span>
      <span class="criteria-text">{{ criteriaText }}</span>
    </section>

    <TaskLinksPanel v-if="taskId" :task-id="taskId" />

    <section v-if="shouldShowLineage" class="lineage-section">
      <h2 class="lineage-heading">🧭 Hierarquia do projeto (Lineage)</h2>
      <LineageTab
        :task="props.task"
        :tasks="props.tasks"
        :projects="props.projects"
        @navigate-task="emit('navigate-task', $event)"
        @navigate-context="emit('navigate-context', $event)"
      />
    </section>

    <div v-else class="standalone-divider" aria-hidden="false">
      <span class="standalone-line" />
      <span class="standalone-label">✦ Contrato avulso — sem árvore de projeto ✦</span>
      <span class="standalone-line" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import TaskLinksPanel from '~/features/progress/components/TaskLinksPanel.vue';
import LineageTab from '~/features/tasks/components/tabs/LineageTab.vue';
import ValueContributionIndicator from '~/features/tasks/components/ui/ValueContributionIndicator.vue';
import { valueContribution } from '~/composables/utils/taskValue';
import { repeatLabel } from '~/composables/utils/repeat';
import { isWaiting } from '~/composables/utils/waiting';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import TaskWaitingBox from '~/features/tasks/components/panels/TaskWaitingBox.vue';
import type { Task } from '~/models/Task';
import { useTaskStore } from '~/stores/task';

interface ChecklistEntryObject {
  item?: string;
  completed?: boolean;
}

type ChecklistEntry = string | ChecklistEntryObject;

interface ContextProject {
  _id?: string;
  id?: string;
  name?: string;
}

interface ContextTask {
  _id?: string;
  id?: string;
  kind?: 'quest' | 'upkeep' | string;
  pillar?: 'sleep' | 'food' | 'order' | string;
  microTaskType?: string;
  parentRecurringId?: string;
  recurringRule?: { frequency?: string };
  project?: string | ContextProject;
  parentTaskId?: string;
  parentId?: string;
  parentWbsNodeId?: string;
  waveId?: string;
  milestoneId?: string;
  prevention?: boolean;
  pomodorosPlanned?: number;
  pomodorosDid?: number;
  checklist?: ChecklistEntry[];
  deadline?: string | Date | null;
  repeat?: Task['repeat'];
  late?: boolean;
  shelf?: Task['shelf'];
  waiting?: Task['waiting'];
  postponeCount?: number;
  successCriteria?: string;
  definitionOfDone?: string;
}

interface Props {
  task?: ContextTask | null;
  tasks?: ContextTask[];
  projects?: ContextProject[];
}

const props = withDefaults(defineProps<Props>(), {
  task: null,
  tasks: () => [],
  projects: () => [],
});

const emit = defineEmits<{
  (event: 'navigate-task', taskId: string): void;
  (
    event: 'navigate-context',
    payload: {
      level: 'objective' | 'project' | 'wbs' | 'parent' | 'current';
      targetTaskId: string;
      projectId?: string;
      wbsNodeId?: string;
    },
  ): void;
}>();

const { isPhone } = usePhoneLayout();
const waiting = computed(() => isWaiting(props.task));
const taskId = computed(() => String(props.task?._id ?? props.task?.id ?? ''));
const isUpkeep = computed(() => props.task?.kind === 'upkeep');

const pillarLabel = computed(() => {
  const pillar = props.task?.pillar;
  if (pillar === 'sleep') return 'Sono';
  if (pillar === 'food') return 'Alimentação';
  return 'Ordem';
});

const habitFrequencyLabel = computed(() => {
  const t = props.task;
  const isHabit =
    t?.microTaskType === 'habit' || Boolean(t?.parentRecurringId) || Boolean(t?.recurringRule);
  if (!isHabit) return '';
  const freq = String(t?.recurringRule?.frequency || 'daily').toLowerCase();
  if (freq === 'weekdays') return 'dias úteis';
  if (freq === 'weekly') return 'semanal';
  if (freq === 'biweekly') return 'quinzenal';
  if (freq === 'monthly') return 'mensal';
  return 'diário';
});

const projectLabel = computed(() => {
  const p = props.task?.project;
  if (!p) return '';
  if (typeof p === 'object') return String(p.name || '').trim();
  const byId = (props.projects || []).find((pr) => String(pr._id || pr.id || '') === String(p));
  if (byId?.name) return String(byId.name).trim();
  return String(p).trim();
});

const isRoutineProject = computed(() => {
  const name = projectLabel.value.toLowerCase();
  return !name || name === 'cotidiano' || name === 'rotina' || name === 'geral';
});

// conta com todas as tarefas da store: a lista que chega por prop pode estar filtrada pelo mural
const taskStore = useTaskStore();
const contribution = computed(() => {
  if (isRoutineProject.value) return null;
  const stored = taskStore.tasks.find((t) => String(t._id ?? t.id) === taskId.value);
  return valueContribution(stored ?? (props.task as Partial<Task>), taskStore.tasks, props.projects);
});

const originMeta = computed(() => {
  if (props.task?.milestoneId) return 'Marco vinculado';
  if (props.task?.waveId) return 'Onda ativa';
  if (props.task?.parentWbsNodeId) return 'Pacote WBS';
  if (isRoutineProject.value) return 'Contrato do cotidiano';
  return 'Missão do projeto';
});

const parsedDeadline = computed<Date | null>(() => {
  const raw = props.task?.deadline;
  if (!raw) return null;
  const target = new Date(raw);
  return Number.isNaN(target.getTime()) ? null : target;
});

const deadlineDaysDiff = computed<number | null>(() => {
  const target = parsedDeadline.value;
  if (!target) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const copy = new Date(target);
  copy.setHours(0, 0, 0, 0);
  return Math.round((copy.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
});

const isDeadlineUrgent = computed(() => {
  const diff = deadlineDaysDiff.value;
  if (waiting.value) return false;
  return Boolean(props.task?.late) || (diff !== null && diff <= 0);
});

const deadlineStatusLabel = computed(() => {
  const diff = deadlineDaysDiff.value;
  if (waiting.value) return 'Em espera';
  if (props.task?.late || (diff !== null && diff < 0)) return 'Atrasada';
  if (diff === 0) return 'Prazo hoje';
  if (diff === 1) return 'Vence amanhã';
  if (diff !== null) return `Vence em ${diff} dias`;
  return 'Sem prazo';
});

const deadlineMetaLabel = computed(() => {
  const parts: string[] = [];
  if (parsedDeadline.value) {
    parts.push(parsedDeadline.value.toLocaleDateString('pt-BR'));
  }
  const postpone = Number(props.task?.postponeCount ?? 0);
  if (postpone > 0) {
    parts.push(`Adiada ${postpone}x`);
  }
  return parts.length ? parts.join(' · ') : 'Defina uma data na aba Geral';
});

const effortPrimaryLabel = computed(() => {
  const planned = Math.max(0, Number(props.task?.pomodorosPlanned ?? 0));
  if (planned <= 0) return 'Não estimado';
  return `${planned} pomodoro${planned === 1 ? '' : 's'}`;
});

const effortMetaLabel = computed(() => {
  const done = Math.max(0, Number(props.task?.pomodorosDid ?? 0));
  if (done <= 0) return 'Pronto para iniciar';
  return `${done} concluído${done === 1 ? '' : 's'}`;
});

const checklistStats = computed(() => {
  const list = Array.isArray(props.task?.checklist) ? props.task.checklist : [];
  const total = list.length;
  if (total === 0) return { completed: 0, total: 0, percent: 0 };
  const completed = list.filter((item) => typeof item !== 'string' && Boolean(item?.completed)).length;
  return {
    completed,
    total,
    percent: Math.round((completed / total) * 100),
  };
});

const checklistPrimaryLabel = computed(() => {
  const { completed, total } = checklistStats.value;
  if (total === 0) return 'Sem passos';
  return `${completed}/${total} passos`;
});

const criteriaText = computed(() => {
  return String(props.task?.successCriteria || props.task?.definitionOfDone || '').trim();
});

const hasExplicitHierarchy = computed(() => {
  const t = props.task;
  if (!t) return false;
  return Boolean(t.parentTaskId || t.parentId || t.parentWbsNodeId || t.waveId || t.milestoneId);
});

const shouldShowLineage = computed(() => {
  if (hasExplicitHierarchy.value) return true;
  if (isRoutineProject.value) return false;
  return true;
});
</script>

<style scoped>
.context-tab {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
  height: 100%;
  padding: 0 5% 0.75rem;
  box-sizing: border-box;
  overflow-y: auto;
  overflow-x: hidden;
  font-family: 'Irish Grover', cursive;
  color: #3e2723;
}

.context-title {
  margin: 0;
  font-size: 1.95rem;
  line-height: 1.1;
  letter-spacing: 0.02em;
  color: #3a1c08;
  text-shadow: 0 1px 0 rgba(255, 244, 214, 0.75);
}

.context-badges {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.45rem;
}

.badge-pill {
  display: inline-flex;
  align-items: center;
  padding: 5px 12px;
  border-radius: 999px;
  font-size: 0.82rem;
  letter-spacing: 0.02em;
  line-height: 1.2;
}

.badge-kind {
  background: linear-gradient(180deg, #914712 0%, #6e3208 100%);
  color: #fdf2d8;
  border: 1.5px solid #4e2204;
  box-shadow:
    inset 0 1px 0 rgba(255, 224, 150, 0.3),
    0 1px 3px rgba(30, 12, 2, 0.3);
}

.badge-habit {
  background: linear-gradient(180deg, #f8e4a8 0%, #e6c16d 100%);
  color: #3a1c08;
  border: 1.5px solid rgba(110, 50, 8, 0.5);
  box-shadow:
    inset 0 1px 0 rgba(255, 248, 220, 0.65),
    0 1px 2px rgba(45, 22, 6, 0.2);
}

.badge-prevention {
  background: rgba(92, 58, 30, 0.14);
  color: #3a1c08;
  border: 1.5px solid rgba(92, 58, 30, 0.35);
}

.context-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.65rem;
}

.info-card {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding: 0.7rem 0.85rem;
  border-radius: 10px;
  border: 1.5px solid rgba(92, 58, 30, 0.3);
  background: linear-gradient(180deg, rgba(250, 236, 198, 0.7) 0%, rgba(236, 211, 158, 0.52) 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 248, 226, 0.6),
    0 1px 3px rgba(45, 22, 6, 0.12);
}

.card-eyebrow {
  font-size: 0.78rem;
  color: #6b4423;
  letter-spacing: 0.03em;
}

.card-value {
  font-size: 1rem;
  line-height: 1.2;
  color: #2e1606;
  word-break: break-word;
}

.card-value.is-warning {
  color: #8b2615;
}

.card-meta {
  font-size: 0.76rem;
  color: #6b4423;
  line-height: 1.25;
}

.mini-progress {
  margin-top: 0.2rem;
  height: 8px;
  width: 100%;
  border-radius: 999px;
  background: rgba(92, 58, 30, 0.16);
  overflow: hidden;
  box-shadow: inset 0 1px 2px rgba(45, 22, 6, 0.18);
}

.mini-progress__fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #b86b1b, #7c3f09);
  transition: width 260ms ease;
}

.mini-progress__fill.is-done {
  background: #2e7d32;
}

.criteria-callout {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  padding: 0.65rem 0.9rem;
  border-left: 3.5px solid #8b5a2b;
  border-radius: 0 8px 8px 0;
  background: rgba(248, 234, 202, 0.55);
  box-shadow: inset 0 1px 0 rgba(255, 248, 226, 0.5);
}

.criteria-label {
  font-size: 0.78rem;
  color: #6b4423;
}

.criteria-text {
  font-size: 0.9rem;
  line-height: 1.3;
  color: #2e1606;
}

.lineage-section {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  min-height: 0;
}

.lineage-heading {
  margin: 0;
  font-size: 0.95rem;
  color: #3a1c08;
}

.standalone-divider {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  margin-top: 0.35rem;
  opacity: 0.85;
}

.standalone-line {
  flex: 1;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(92, 58, 30, 0.38), transparent);
}

.standalone-label {
  font-size: 0.78rem;
  color: #6b4423;
  font-style: italic;
  text-align: center;
  white-space: nowrap;
}

@media (max-width: 1600px), (max-height: 880px) {
  .badge-pill {
    font-size: 0.88rem;
  }

  .card-eyebrow,
  .card-meta,
  .criteria-label,
  .standalone-label {
    font-size: 0.84rem;
  }

  .card-value {
    font-size: 1.08rem;
  }

  .criteria-text {
    font-size: 0.96rem;
  }

  .lineage-heading {
    font-size: 1.02rem;
  }
}

@media (max-width: 480px) {
  .context-grid {
    grid-template-columns: 1fr;
  }

  .standalone-label {
    white-space: normal;
  }
}
</style>
