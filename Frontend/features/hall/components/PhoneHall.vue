<!--
  Saguão no celular: moldura física de madeira/couro com iluminação pelo horário, faixa do Herói com cantoneiras,
  missão em destaque em pergaminho com selo de cera, botão rebitado de foco, atalhos de sala, placa entalhada de
  contadores e prévia compacta das próximas missões da fila.
-->
<template>
  <PhoneRoom art="hall" :eyebrow="greeting" :title="today" art-pos="50% 62%" :time-mood="timeMood" tall>
    <template #ambient>
      <span class="hall-glow is-hearth" aria-hidden="true" />
      <span class="hall-glow is-torch" aria-hidden="true" />
    </template>

    <PhoneHeroBanner />

    <h2 v-if="nextStep" class="hall-section-label">Missão em destaque</h2>

    <NuxtLink v-if="nextStep" :to="`/tasks?taskId=${nextStep.taskId}`" class="ph-card hall-next-card">
      <span class="ph-seal" :class="{ 'is-red': urgent }" aria-hidden="true">
        P{{ nextStep.priority }}
      </span>
      <span class="ph-card-text">
        <span class="ph-card-title">{{ nextStep.name }}</span>
        <span class="ph-card-meta">
          <span v-if="isLateNext" class="is-late">Atrasada · </span>Próximo passo · {{ nextDetail }}
        </span>
      </span>
      <span class="hall-card-arrow" aria-hidden="true">›</span>
    </NuxtLink>
    <p v-else-if="isOn('next-step')" class="ph-empty hall-empty">
      Nenhuma missão aberta. O mural espera o próximo contrato.
    </p>

    <WhyLink v-if="nextStep" id="next-step" :detail="`${nextStep.name}: ${nextStep.reason}.`" />

    <button type="button" class="ph-btn has-rivets hall-focus" @click="onFocus">
      <PhoneIcon name="focus" :size="18" tone="light" />
      <span>{{ isIdle ? `Começar foco de ${focusMinutes} min` : `Voltar ao foco · ${display}` }}</span>
    </button>

    <nav class="hall-tiles" aria-label="Outras salas">
      <NuxtLink
        v-for="tile in TILES"
        :key="tile.to"
        :to="tile.to"
        class="ph-tile hall-tile"
        :class="{ 'has-news': tile.to === '/chronicles' && hasNewChronicle }"
      >
        <span v-if="tile.to === '/day' && todayDueCount" class="tile-count">
          {{ todayDueCount }}
        </span>
        <span v-if="tile.to === '/chronicles' && hasNewChronicle" class="tile-dot" aria-hidden="true" />
        <PhoneIcon :name="tile.icon" :size="21" />
        {{ tile.to === '/chronicles' && hasNewChronicle ? 'Nova crônica!' : tile.label }}
      </NuxtLink>
    </nav>

    <!-- placa entalhada na madeira: 3 contadores escaneáveis, atrasadas e foco do dia -->
    <button type="button" class="hall-ledger" @click="uiGuild.openReceptionModal()">
      <span class="ledger-cols">
        <span class="ledger-stat">
          <span class="ledger-num">
            <strong>{{ counts.todo }}</strong>
            <span v-if="overdueCount" class="ledger-late">{{ overdueCount }} venc.</span>
          </span>
          <small>a cumprir</small>
        </span>
        <span class="ledger-stat">
          <strong>{{ counts.doing }}</strong>
          <small>em combate</small>
        </span>
        <span class="ledger-stat">
          <strong>{{ counts.done }}</strong>
          <small>{{ counts.done === 1 ? 'vitória' : 'vitórias' }}</small>
        </span>
      </span>
      <span v-if="focusedToday > 0" class="ledger-progress">
        <span class="ledger-progress-row">
          <span>Foco hoje: {{ focusedTodayText }}</span>
          <span v-if="focusTarget > 0">{{ focusProgressPct }}%</span>
        </span>
        <span v-if="focusTarget > 0" class="ledger-progress-track" aria-hidden="true">
          <span class="ledger-progress-fill" :style="{ width: `${focusProgressPct}%` }" />
        </span>
      </span>
    </button>

    <section v-if="queuePreview.length" class="hall-queue" aria-label="A seguir no mural">
      <h2 class="hall-section-label">A seguir no mural</h2>
      <NuxtLink
        v-for="item in queuePreview"
        :key="item.id"
        :to="`/tasks?taskId=${item.id}`"
        class="hall-queue-strip"
      >
        <span class="queue-pin" :class="{ 'is-red': item.high }" aria-hidden="true" />
        <span class="queue-text">
          <span class="queue-name">{{ item.name }}</span>
          <span class="queue-meta">
            <span v-if="item.late" class="is-late">Atrasada · </span>{{ item.meta }}
          </span>
        </span>
        <span class="queue-arrow" aria-hidden="true">›</span>
      </NuxtLink>
    </section>

    <GuildReceptionDesk />
  </PhoneRoom>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, toRef } from 'vue';
import WhyLink from '~/components/shared/WhyLink.vue';
import { useSuggestions } from '~/composables/useSuggestions';
import PhoneRoom from '~/components/phone/PhoneRoom.vue';
import PhoneIcon from '~/components/phone/PhoneIcon.vue';
import GuildReceptionDesk from '~/features/hall/components/GuildReceptionDesk.vue';
import PhoneHeroBanner from '~/features/hall/components/PhoneHeroBanner.vue';
import { useNewChronicle } from '~/features/chronicles/composables/useNewChronicle';
import { isTaskLate } from '~/features/tasks/composables/cardAccents';
import {
  archivedProjectIds,
  boardCounts,
  withoutArchivedOpenTasks,
} from '~/features/tasks/composables/kanbanRules';
import { dueText, minutesText } from '~/features/tasks/composables/taskRow';
import { useCognitiveSummary } from '~/features/tasks/composables/useCognitiveSummary';
import { useGameOn } from '~/composables/useGameSwitch';
import { playTask } from '~/composables/usePlayTask';
import { usePomodoro } from '~/composables/usePomodoro';
import { enterFocusMode } from '~/composables/ui/useFocusMode';
import { openFocusPanel } from '~/composables/ui/useFocusPanel';
import { dayKey } from '~/composables/utils/dayKeys';
import { isTaskDone } from '~/composables/utils/taskDates';
import { priorityBucket } from '~/composables/utils/taskFilters';
import { isWaiting } from '~/composables/utils/waiting';
import { useProjectStore } from '~/stores/project';
import { useTaskStore } from '~/stores/task';
import { useUiGuildStore } from '~/stores/uiGuild';

const { isOn } = useSuggestions();
const gameOn = useGameOn();

const TILES = [
  { to: '/day', icon: 'day', label: 'Meu dia' },
  { to: '/projects', icon: 'projects', label: 'Projetos' },
  { to: '/chronicles', icon: 'chronicles', label: 'Crônicas' },
] as const;

const uiGuild = useUiGuildStore();
const taskStore = useTaskStore();
const projectStore = useProjectStore();
const { hasNewChronicle } = useNewChronicle();
const { isIdle, display, config, deepWorkToday } = usePomodoro();
const focusMinutes = computed(() => Math.round(config.value.focusSeconds / 60));

const currentHour = computed(() => new Date().getHours());
const timeMood = computed<'morning' | 'afternoon' | 'night'>(() => {
  if (currentHour.value < 12) return 'morning';
  if (currentHour.value < 18) return 'afternoon';
  return 'night';
});
const greeting = computed(() => {
  const hello =
    timeMood.value === 'morning'
      ? 'Bom dia'
      : timeMood.value === 'afternoon'
        ? 'Boa tarde'
        : 'Boa noite';
  return gameOn.value ? `${hello}, Aventureiro` : hello;
});

const today = computed(() => {
  const text = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date());
  return (text.charAt(0).toUpperCase() + text.slice(1)).replace('-feira', '');
});

/** as mesmas missões do mural: sem as abertas de projeto arquivado */
const tasks = computed(() =>
  withoutArchivedOpenTasks(taskStore.tasks, archivedProjectIds(projectStore.projects)),
);
const openBoardTasks = computed(() =>
  tasks.value.filter(
    (t) =>
      !isTaskDone(t) &&
      !isWaiting(t) &&
      !(t.recurringRule && t.isRecurringInstance === false && !t.parentRecurringId),
  ),
);
const overdueCount = computed(() => openBoardTasks.value.filter((t) => isTaskLate(t)).length);
const todayDueCount = computed(() => {
  const todayStr = dayKey(new Date());
  return openBoardTasks.value.filter((t) => {
    if (isTaskLate(t)) return true;
    if (!t.deadline) return false;
    const d = new Date(t.deadline);
    return !Number.isNaN(d.getTime()) && dayKey(d) === todayStr;
  }).length;
});
const counts = computed(() => boardCounts(tasks.value));
const { nextStep } = useCognitiveSummary(tasks, toRef(projectStore, 'projects'), ref(7));
const urgent = computed(() => priorityBucket(nextStep.value?.priority) === 'high');
const isLateNext = computed(() => (nextStep.value ? isTaskLate(nextStep.value.task) : false));
const nextDetail = computed(() => {
  const minutes = minutesText(nextStep.value?.task?.pertExpectedMinutes);
  const reason = nextStep.value?.reason.startsWith('Próximo passo') ? '' : nextStep.value?.reason;
  return [minutes, reason].filter(Boolean).join(' · ') || 'prioridade';
});

const queuePreview = computed(() => {
  const featuredId = nextStep.value?.taskId;
  return openBoardTasks.value
    .filter((t) => String(t._id ?? t.id ?? '') && String(t._id ?? t.id) !== featuredId)
    .sort((a, b) => Number(b.priority ?? 1) - Number(a.priority ?? 1))
    .slice(0, 2)
    .map((t) => ({
      id: String(t._id ?? t.id),
      name: t.name,
      high: priorityBucket(t.priority) === 'high',
      late: isTaskLate(t),
      meta: [dueText(t), minutesText(t.pertExpectedMinutes)].filter(Boolean).join(' · '),
    }));
});

const focusedToday = computed(() => Math.max(0, Math.round(deepWorkToday.value?.minutesToday ?? 0)));
const focusTarget = computed(() => Math.max(0, Math.round(deepWorkToday.value?.targetMinutes ?? 0)));
const focusedTodayText = computed(() => minutesText(focusedToday.value) || `${focusedToday.value} min`);
const focusProgressPct = computed(() =>
  focusTarget.value > 0 ? Math.min(100, Math.round((focusedToday.value / focusTarget.value) * 100)) : 0,
);

function onFocus() {
  if (!isIdle.value) enterFocusMode();
  else if (nextStep.value) playTask(nextStep.value.task);
  else openFocusPanel();
}

onMounted(() => {
  uiGuild.setActiveRoom('hall');
  void taskStore.loadTasks?.();
  void projectStore.loadProjects?.();
});
</script>

<style scoped src="./PhoneHall.css"></style>
