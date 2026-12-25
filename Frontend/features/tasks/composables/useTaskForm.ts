// A lógica do formulário da missão, sem tela: datas, tipo, hábito, projeto pelo nome, preencher com IA e validade.
// Cada mudança vai para o rascunho da folha (`useTaskDraft`). Quem desenha: `TaskForm.vue` (a folha do mural, no
// computador) e `PhoneTaskForm.vue` (o contrato em tela cheia, no celular).
import { computed, ref, watch } from 'vue';
import { useApi } from '~/composables/api/useApi';
import { useTaskDraft, type TaskPatch } from '~/features/tasks/composables/useTaskDraft';
import { useSettings } from '~/composables/useSettings';
import { REPEAT_DEFAULT_DAYS, type RepeatMode } from '~/composables/utils/repeat';
import { isWeeklyGoal } from '~/composables/utils/habitRule';
import { useLifeAreas } from '~/composables/useLifeAreas';
import { areaName, inheritedArea } from '~/composables/utils/lifeAreas';
import { WORK_TYPES, inheritedWorkType } from '~/composables/utils/workType';
import type { TaskLike } from '~/models/Task';
import type { Project } from '~/models/Project';

const DAILY = { frequency: 'daily', interval: 1 };

const AI_NUMBERS = [
  'difficult',
  'priority',
  'pertOptimisticMinutes',
  'pertMostLikelyMinutes',
  'pertPessimisticMinutes',
  'pertExpectedMinutes',
  'pomodorosPlanned',
] as const;

interface TaskFormProps {
  task: TaskLike;
  projects: Project[];
  deadline?: string | Date;
}

interface TaskFormOptions {
  /** já nasce com o tipo hábito */
  isHabit?: boolean;
  onValid: (valid: boolean) => void;
  /** o nome do botão de salvar, citado no aviso da IA */
  saveLabel: () => string;
}

/** Os campos que a IA (ou, sem ela, o servidor) sugere para o rascunho. */
interface AiDraft
  extends
    Pick<TaskLike, 'description' | 'successCriteria' | 'definitionOfDone' | 'kind' | 'pillar'>,
    Partial<Record<(typeof AI_NUMBERS)[number], number>> {
  isHabit?: boolean;
  frequency?: string;
  deadline?: string;
  checklist?: unknown[];
  source?: string;
}

export function useTaskForm(props: TaskFormProps, { isHabit, onValid, saveLabel }: TaskFormOptions) {
  const { edit, field } = useTaskDraft(() => props.task);

  // Derived list of project names for the select
  const projectNames = computed(() => (props.projects || []).map((p) => p.name).filter(Boolean));

  const localDeadline = ref<TaskLike['deadline']>(props.task.deadline);

  // Sincronização de entrada (props → local)
  watch(
    () => props.deadline,
    (val) => {
      localDeadline.value = val;
    },
  );

  // Formatadores
  const formattedDeadline = computed(() => {
    return localDeadline.value ? formatDateToDDMMYYYY(localDeadline.value) : '';
  });

  function getYesterday() {
    const date = new Date();
    date.setDate(date.getDate() - 1); // Subtrai um dia
    return date;
  }

  function formatDateToDDMMYYYY(date: string | Date | null | undefined) {
    if (!date) return '';
    const d = new Date(date);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  }

  const canEnrichWithAi = computed(() => Boolean(props.task?.name?.trim()));
  const enriching = ref(false);
  const enrichNotice = ref('');

  function parseLocalIsoDate(iso: unknown) {
    if (typeof iso !== 'string') return null;
    const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return null;
    const [, y, m, d] = match;
    return new Date(Number(y), Number(m) - 1, Number(d), 12, 0, 0);
  }

  async function enrichWithAi() {
    if (!canEnrichWithAi.value || enriching.value) return;
    enriching.value = true;
    enrichNotice.value = '';
    try {
      const { data, error } = await useApi('/tasks/ai/draft').post<AiDraft>({
        title: (props.task.name ?? '').trim(),
        project: typeof props.task.project === 'string' ? props.task.project : undefined,
        existingDescription: props.task.description?.trim() || undefined,
      });
      if (error || !data) {
        enrichNotice.value = 'Não foi possível gerar os campos agora. Tente novamente em instantes.';
        return;
      }

      const patch: TaskPatch = {};
      for (const name of ['description', 'successCriteria', 'definitionOfDone'] as const) {
        if (data[name]) patch[name] = data[name];
      }
      for (const name of AI_NUMBERS) {
        if (Number.isFinite(Number(data[name]))) patch[name] = Number(data[name]);
      }

      if (data.kind === 'upkeep' || data.kind === 'quest') {
        Object.assign(patch, kindPatch(data.kind));
        if (data.kind === 'upkeep' && data.pillar) patch.pillar = data.pillar;
      }

      microTaskTypeUi.value = data.isHabit ? 'habit' : 'None';
      patch.microTaskType = data.isHabit ? 'habit' : undefined;
      patch.recurringRule = data.isHabit
        ? { ...DAILY, frequency: data.frequency || 'daily' }
        : undefined;

      const parsedDeadline = parseLocalIsoDate(data.deadline);
      if (parsedDeadline) {
        localDeadline.value = parsedDeadline;
        patch.deadline = parsedDeadline.toISOString();
      }

      if (Array.isArray(data.checklist) && data.checklist.length > 0) {
        patch.checklist = data.checklist.map((item: unknown) => ({
          item: String(item),
          completed: false,
        }));
      }
      edit(patch);

      const pertSummary = data.pertExpectedMinutes ? ` PERT ~${data.pertExpectedMinutes}min` : '';
      enrichNotice.value =
        data.source === 'ai'
          ? `Campos preenchidos pela IA (${pertSummary.trim()}, ${props.task.pomodorosPlanned}p). Revise e clique em ${saveLabel()}.`
          : `Preenchimento local aplicado (IA indisponível; ${pertSummary.trim()}, ${props.task.pomodorosPlanned}p). Revise e clique em ${saveLabel()}.`;
    } finally {
      enriching.value = false;
    }
  }

  /** Uma ocorrência de um hábito que já existe (e não uma tarefa nova, ou comum virando hábito). */
  const isSeries = computed(
    () => Boolean(props.task._id ?? props.task.id) && Boolean(props.task.parentRecurringId),
  );

  const microTaskTypeUi = ref(
    props.task.microTaskType === 'habit' || isHabit ? 'habit' : props.task.microTaskType || 'None',
  );

  /** a regra que já havia, com intervalo; sem regra, todo dia */
  function habitRule() {
    const rule = props.task.recurringRule;
    return rule ? { ...rule, interval: rule.interval || 1 } : { ...DAILY };
  }
  const frequency = computed({
    get: () => props.task.recurringRule?.frequency,
    set: (value: string) => edit({ recurringRule: { ...props.task.recurringRule, frequency: value } }),
  });

  function toggleHabit() {
    if (isHabitLocal.value) {
      microTaskTypeUi.value = 'None';
      edit({ microTaskType: undefined, recurringRule: undefined });
    } else {
      microTaskTypeUi.value = 'habit';
      edit({ microTaskType: 'habit', recurringRule: habitRule() });
    }
  }

  /** Repetição comum; o hábito tem a dele. `null` desliga também no servidor. */
  const repeatMode = computed({
    get: (): RepeatMode | null => props.task.repeat?.mode ?? null,
    set: (mode) => {
      const days = props.task.repeat?.days ?? REPEAT_DEFAULT_DAYS;
      if (mode === 'after-done') edit({ repeat: { mode, days } });
      else edit({ repeat: mode ? { mode } : null });
    },
  });
  const repeatDays = computed({
    get: () => props.task.repeat?.days ?? REPEAT_DEFAULT_DAYS,
    set: (days: number) => edit({ repeat: { mode: 'after-done', days } }),
  });

  // Quest (padrão) vs Upkeep (manutenção de pilar, sem XP nem moedas)
  const pillarOptions = [
    { title: 'Sono', value: 'sleep' },
    { title: 'Alimentação', value: 'food' },
    { title: 'Ordem', value: 'order' },
  ];
  function kindPatch(kind: string): TaskPatch {
    return { kind, pillar: kind === 'upkeep' ? props.task.pillar || 'order' : undefined };
  }
  const taskKind = computed({
    get: () => (props.task.kind === 'upkeep' ? 'upkeep' : 'quest'),
    set: (value: string) => edit(kindPatch(value)),
  });
  const taskPillar = computed({
    get: () => props.task.pillar || 'order',
    set: (value: string) => edit({ pillar: value }),
  });
  /** O tipo só desta tarefa; a primeira opção (`null`) diz o que ela herda. O projeto aqui é o nome dele. */
  const workType = computed({
    get: () => props.task.workType ?? null,
    set: (value: string | null) => edit({ workType: value }),
  });
  const workTypeOptions = computed(() => {
    const project = (props.projects || []).find((p) => p.name && p.name === props.task.project);
    return [{ title: inheritedWorkType(taskKind.value, project), value: null }, ...WORK_TYPES];
  });

  /** Só no hábito: a tarefa comum fica na área do projeto dela. */
  const { areas, ensure: ensureAreas } = useLifeAreas();
  void ensureAreas();
  const areaId = computed({
    get: () => (areaName(areas.value, props.task.areaId) ? props.task.areaId! : null),
    set: (value: string | null) => edit({ areaId: value }),
  });
  const areaOptions = computed(() => {
    const project = (props.projects || []).find((p) => p.name && p.name === props.task.project);
    return [
      { title: inheritedArea(areas.value, project), value: null },
      ...areas.value.map(({ id, name }) => ({ title: name, value: id })),
    ];
  });

  const { effective: effectiveSettings } = useSettings();
  const isDeepQuest = computed(() => {
    if (taskKind.value !== 'quest') return false;
    const minDiff = effectiveSettings.value.deepMissionMinDifficulty ?? 3;
    const minPomos = effectiveSettings.value.deepMissionMinPomodoros ?? 3;
    return (
      Number(props.task.difficult ?? 0) >= minDiff ||
      Number(props.task.pomodorosPlanned ?? 0) >= minPomos
    );
  });

  // Backend requires `pomodorosPlanned` (Number). If the user hasn't selected effort yet,
  // default to 1 to prevent POST /tasks 400.
  if (
    props.task &&
    (props.task.pomodorosPlanned === null || props.task.pomodorosPlanned === undefined)
  ) {
    edit({ pomodorosPlanned: 1 });
  }

  // Computed property controlado exclusivamente pelo toggle local para permitir ativar e desativar livremente
  const isHabitLocal = computed(() => microTaskTypeUi.value === 'habit');

  // um modelo aplicado de fora (Usar modelo) muda o tipo da tarefa: o seletor acompanha
  watch(
    () => props.task.microTaskType,
    (value) => {
      const next = value || 'None';
      if (microTaskTypeUi.value !== next) microTaskTypeUi.value = next;
    },
  );

  watch(microTaskTypeUi, (value) => {
    const microTaskType = value === 'None' ? undefined : value;
    if (value === 'habit') {
      edit({ microTaskType, repeat: null, recurringRule: habitRule() });
    } else {
      edit({
        microTaskType,
        recurringRule: undefined,
        ...(props.task.checklist === undefined ? { autoGenerateChecklist: true } : {}),
      });
    }
  });

  watch(localDeadline, (val) => {
    const valid = val instanceof Date && !Number.isNaN(val.getTime());
    edit({ deadline: valid ? val.toISOString() : null });
  });

  // Inicializa regra padrão se já é hábito (editando existente)
  if (isHabitLocal.value && !props.task.recurringRule) {
    edit({ recurringRule: { ...DAILY } });
  }

  /** a meta semanal vale até o domingo: ao criar, a data é a do começo */
  const startsGoal = computed(() => !isSeries.value && isWeeklyGoal(props.task.recurringRule));

  /** o projeto pode vir como nome, id ou objeto; o formulário guarda o nome. Desconhecido vira `null` */
  function projectNameOf(value: string | Partial<Project> | undefined, names: string[]): string | null {
    if (!value) return null;
    if (typeof value === 'object' && value.name) return value.name;
    if (typeof value === 'string' && names.includes(value)) return value;
    const id = typeof value === 'string' ? value : (value._id ?? value);
    return (props.projects || []).find((project) => project._id === id)?.name || null;
  }

  function normalizeTaskProject() {
    const names = projectNames.value || [];
    if (!props.task) return;
    // a lista de projetos ainda não chegou (missão aberta por link): limpar agora tiraria a missão do projeto dela
    if (props.task.project && !props.projects?.length) return;
    const name = projectNameOf(props.task.project, names);
    if (props.task.project !== name) edit({ project: name });
  }

  normalizeTaskProject();
  watch(projectNames, () => normalizeTaskProject(), { immediate: true });
  watch(
    () => props.task.project,
    () => normalizeTaskProject(),
  );

  const isValidDate = (dateStr: string | Date) => {
    const date = new Date(dateStr);
    return !isNaN(date.getTime());
  };

  const isFormValid = computed(() => {
    return (
      props.task.name?.trim() !== '' &&
      (!localDeadline.value || isValidDate(localDeadline.value)) &&
      (props.task.pomodorosPlanned ?? 0) > 0
    );
  });

  watch(
    () => [props.task.name, props.task.pomodorosPlanned, localDeadline.value, props.task.microTaskType],
    () => {
      const valid = isFormValid.value;
      onValid(valid);
    },
    { immediate: true },
  );

  return {
    edit,
    name: field('name'),
    description: field('description'),
    successCriteria: field('successCriteria'),
    difficult: field('difficult'),
    priority: field('priority'),
    project: field('project'),
    pomodorosPlanned: field('pomodorosPlanned'),
    kit: field('kit'),
    frequency,
    projectNames,
    localDeadline,
    formattedDeadline,
    getYesterday,
    canEnrichWithAi,
    enriching,
    enrichNotice,
    enrichWithAi,
    isSeries,
    isHabitLocal,
    startsGoal,
    toggleHabit,
    repeatMode,
    repeatDays,
    pillarOptions,
    taskKind,
    taskPillar,
    workType,
    workTypeOptions,
    areaId,
    areaOptions,
    isDeepQuest,
    isFormValid,
  };
}
