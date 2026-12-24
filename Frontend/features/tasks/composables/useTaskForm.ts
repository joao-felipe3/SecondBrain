// A lógica do formulário da missão, sem tela: datas, tipo, hábito, projeto pelo nome, preencher com IA e validade.
// Os campos escrevem direto na tarefa em edição. Quem desenha: `TaskForm.vue` (a folha do mural, no computador) e
// `PhoneTaskForm.vue` (o contrato em tela cheia, no celular).
import { computed, ref, watch } from 'vue';
import { useApi } from '~/composables/api/useApi';
import { useSettings } from '~/composables/useSettings';
import { REPEAT_DEFAULT_DAYS, type RepeatMode } from '~/composables/utils/repeat';
import { WORK_TYPES, inheritedWorkType } from '~/composables/utils/workType';

interface TaskFormProps {
  task: any;
  projects: any[];
  deadline?: string | Date;
}

interface TaskFormOptions {
  /** já nasce com o tipo hábito */
  isHabit?: boolean;
  onValid: (valid: boolean) => void;
  /** o nome do botão de salvar, citado no aviso da IA */
  saveLabel: () => string;
}

export function useTaskForm(props: TaskFormProps, { isHabit, onValid, saveLabel }: TaskFormOptions) {
  // Derived list of project names for the select
  const projectNames = computed(() => (props.projects || []).map((p) => p.name).filter(Boolean));

  const localDeadline = ref<any>(props.task.deadline);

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
      const { data, error } = await useApi('/tasks/ai/draft').post({
        title: props.task.name.trim(),
        project: typeof props.task.project === 'string' ? props.task.project : undefined,
        existingDescription: props.task.description?.trim() || undefined,
      });
      if (error || !data) {
        enrichNotice.value = 'Não foi possível gerar os campos agora. Tente novamente em instantes.';
        return;
      }

      if (data.description) props.task.description = data.description;
      if (data.successCriteria) props.task.successCriteria = data.successCriteria;
      if (data.definitionOfDone) props.task.definitionOfDone = data.definitionOfDone;
      if (Number.isFinite(Number(data.difficult))) props.task.difficult = Number(data.difficult);
      if (Number.isFinite(Number(data.priority))) props.task.priority = Number(data.priority);

      if (data.kind === 'upkeep' || data.kind === 'quest') {
        taskKind.value = data.kind;
        if (data.kind === 'upkeep' && data.pillar) {
          props.task.pillar = data.pillar;
        }
      }

      if (data.isHabit) {
        microTaskTypeUi.value = 'habit';
        props.task.microTaskType = 'habit';
        props.task.recurringRule = {
          frequency: data.frequency || 'daily',
          interval: 1,
        };
      } else {
        microTaskTypeUi.value = 'None';
        props.task.microTaskType = undefined;
        props.task.recurringRule = undefined;
      }

      const parsedDeadline = parseLocalIsoDate(data.deadline);
      if (parsedDeadline) {
        localDeadline.value = parsedDeadline;
        props.task.deadline = parsedDeadline.toISOString();
      }

      if (Number.isFinite(Number(data.pertOptimisticMinutes))) {
        props.task.pertOptimisticMinutes = Number(data.pertOptimisticMinutes);
      }
      if (Number.isFinite(Number(data.pertMostLikelyMinutes))) {
        props.task.pertMostLikelyMinutes = Number(data.pertMostLikelyMinutes);
      }
      if (Number.isFinite(Number(data.pertPessimisticMinutes))) {
        props.task.pertPessimisticMinutes = Number(data.pertPessimisticMinutes);
      }
      if (Number.isFinite(Number(data.pertExpectedMinutes))) {
        props.task.pertExpectedMinutes = Number(data.pertExpectedMinutes);
      }
      if (Number.isFinite(Number(data.pomodorosPlanned))) {
        props.task.pomodorosPlanned = Number(data.pomodorosPlanned);
      }

      if (Array.isArray(data.checklist) && data.checklist.length > 0) {
        props.task.checklist = data.checklist.map((item: unknown) => ({
          item: String(item),
          completed: false,
        }));
      }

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

  function toggleHabit() {
    if (isHabitLocal.value) {
      microTaskTypeUi.value = 'None';
      props.task.microTaskType = undefined;
      props.task.recurringRule = undefined;
    } else {
      microTaskTypeUi.value = 'habit';
      props.task.microTaskType = 'habit';
      if (!props.task.recurringRule) {
        props.task.recurringRule = { frequency: 'daily', interval: 1 };
      } else if (!props.task.recurringRule.interval) {
        props.task.recurringRule.interval = 1;
      }
    }
  }

  /** Repetição comum; o hábito tem a dele. `null` desliga também no servidor. */
  const repeatMode = computed({
    get: (): RepeatMode | null => props.task.repeat?.mode ?? null,
    set: (mode) => {
      if (mode === 'after-done') {
        props.task.repeat = { mode, days: props.task.repeat?.days ?? REPEAT_DEFAULT_DAYS };
      } else props.task.repeat = mode ? { mode } : null;
    },
  });
  const repeatDays = computed({
    get: () => props.task.repeat?.days ?? REPEAT_DEFAULT_DAYS,
    set: (days: number) => {
      props.task.repeat = { mode: 'after-done', days };
    },
  });

  // Quest (padrão) vs Upkeep (manutenção de pilar, sem XP nem moedas)
  const pillarOptions = [
    { title: 'Sono', value: 'sleep' },
    { title: 'Alimentação', value: 'food' },
    { title: 'Ordem', value: 'order' },
  ];
  const taskKind = computed({
    get: () => (props.task.kind === 'upkeep' ? 'upkeep' : 'quest'),
    set: (value: string) => {
      props.task.kind = value;
      if (value === 'upkeep' && !props.task.pillar) {
        props.task.pillar = 'order';
      } else if (value === 'quest') {
        props.task.pillar = undefined;
      }
    },
  });
  const taskPillar = computed({
    get: () => props.task.pillar || 'order',
    set: (value: string) => {
      props.task.pillar = value;
    },
  });
  /** O tipo só desta tarefa; a primeira opção (`null`) diz o que ela herda. O projeto aqui é o nome dele. */
  const workType = computed({
    get: () => props.task.workType ?? null,
    set: (value: string | null) => {
      props.task.workType = value;
    },
  });
  const workTypeOptions = computed(() => {
    const project = (props.projects || []).find((p) => p.name && p.name === props.task.project);
    return [{ title: inheritedWorkType(taskKind.value, project), value: null }, ...WORK_TYPES];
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
    props.task.pomodorosPlanned = 1;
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
    props.task.microTaskType = value === 'None' ? undefined : value;

    if (value === 'habit') {
      props.task.repeat = null;
      if (!props.task.recurringRule) {
        props.task.recurringRule = { frequency: 'daily', interval: 1 };
      } else if (!props.task.recurringRule.interval) {
        props.task.recurringRule.interval = 1;
      }
    } else {
      props.task.recurringRule = undefined;
      if (props.task.checklist === undefined) {
        props.task.autoGenerateChecklist = true;
      }
    }
  });

  watch(localDeadline, (val) => {
    if (val && val instanceof Date && !Number.isNaN(val.getTime())) {
      props.task.deadline = val.toISOString();
    } else {
      props.task.deadline = null;
    }
  });

  // Inicializa regra padrão se já é hábito (editando existente)
  if (isHabitLocal.value && !props.task.recurringRule) {
    props.task.recurringRule = { frequency: 'daily', interval: 1 };
  }

  function normalizeTaskProject() {
    const names = projectNames.value || [];
    if (!props.task) return;
    // a lista de projetos ainda não chegou (missão aberta por link): limpar agora tiraria a missão do projeto dela
    if (props.task.project && !props.projects?.length) return;
    const p = props.task.project;
    if (!p) {
      props.task.project = null;
      return;
    }

    if (typeof p === 'object') {
      if (p.name) {
        props.task.project = p.name;
        return;
      }
      const foundById = (props.projects || []).find((pr) => pr._id === p._id);
      props.task.project = foundById ? foundById.name || null : null;
      return;
    }

    if (typeof p === 'string') {
      if (names.includes(p)) return;
      // or it may be an id that we can map to a name
      const found = (props.projects || []).find((pr) => pr._id === p);
      if (found) {
        props.task.project = found.name || null;
        return;
      }
      // otherwise clear invalid value
      props.task.project = null;
    }
  }

  normalizeTaskProject();
  watch(projectNames, () => normalizeTaskProject(), { immediate: true });
  watch(
    () => props.task.project,
    () => normalizeTaskProject(),
  );

  const isValidDate = (dateStr: any) => {
    const date = new Date(dateStr);
    return !isNaN(date.getTime());
  };

  const isFormValid = computed(() => {
    return (
      props.task.name?.trim() !== '' &&
      (!localDeadline.value || isValidDate(localDeadline.value)) &&
      props.task.pomodorosPlanned > 0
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
    toggleHabit,
    repeatMode,
    repeatDays,
    pillarOptions,
    taskKind,
    taskPillar,
    workType,
    workTypeOptions,
    isDeepQuest,
    isFormValid,
  };
}
