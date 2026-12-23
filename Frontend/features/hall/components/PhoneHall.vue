<!--
  Saguão no celular: a cena fica na metade de cima, só para ver; embaixo, o que importa agora (o próximo passo e
  começar o foco nele) e os caminhos que não estão na barra. No computador é o `HallRoom.vue`, a cena inteira.
-->
<template>
  <PhoneRoom art="hall" :title="today" tall>
    <NuxtLink v-if="nextStep" :to="`/tasks?taskId=${nextStep.taskId}`" class="ph-card">
      <span class="ph-seal" :class="{ 'is-red': urgent }" aria-hidden="true">
        P{{ nextStep.priority }}
      </span>
      <span class="ph-card-text">
        <span class="ph-card-title">{{ nextStep.name }}</span>
        <span class="ph-card-meta">Próximo passo · {{ nextDetail }}</span>
      </span>
    </NuxtLink>
    <p v-else-if="isOn('next-step')" class="ph-empty hall-empty">
      Nenhuma missão aberta. O mural espera o próximo contrato.
    </p>

    <WhyLink v-if="nextStep" id="next-step" :detail="`${nextStep.name}: ${nextStep.reason}.`" />

    <button type="button" class="ph-btn hall-focus" @click="onFocus">
      {{ isIdle ? `Começar foco de ${focusMinutes} min` : `Voltar ao foco · ${display}` }}
    </button>

    <nav class="hall-tiles" aria-label="Outras salas">
      <NuxtLink v-for="tile in TILES" :key="tile.to" :to="tile.to" class="ph-tile">
        <span aria-hidden="true">{{ tile.icon }}</span>
        {{ tile.to === '/chronicles' && hasNewChronicle ? 'Nova crônica!' : tile.label }}
      </NuxtLink>
    </nav>

    <!-- a folha do balcão: sequência, contas e XP -->
    <button type="button" class="hall-ledger" @click="uiGuild.openReceptionModal()">
      {{ counts.todo }} a cumprir · {{ counts.doing }} em combate · {{ counts.done }}
      {{ counts.done === 1 ? 'vitória' : 'vitórias' }}
      <span aria-hidden="true">›</span>
    </button>
    <GuildReceptionDesk />
  </PhoneRoom>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, toRef } from 'vue';
import WhyLink from '~/components/shared/WhyLink.vue';
import { useSuggestions } from '~/composables/useSuggestions';
import PhoneRoom from '~/components/phone/PhoneRoom.vue';
import GuildReceptionDesk from '~/features/hall/components/GuildReceptionDesk.vue';
import { useNewChronicle } from '~/features/chronicles/composables/useNewChronicle';
import {
  archivedProjectIds,
  boardCounts,
  withoutArchivedOpenTasks,
} from '~/features/tasks/composables/kanbanRules';
import { minutesText } from '~/features/tasks/composables/taskRow';
import { useCognitiveSummary } from '~/features/tasks/composables/useCognitiveSummary';
import { playTask } from '~/composables/usePlayTask';
import { usePomodoro } from '~/composables/usePomodoro';
import { enterFocusMode } from '~/composables/ui/useFocusMode';
import { openFocusPanel } from '~/composables/ui/useFocusPanel';
import { priorityBucket } from '~/composables/utils/taskFilters';
import { useProjectStore } from '~/stores/project';
import { useTaskStore } from '~/stores/task';
import { useUiGuildStore } from '~/stores/uiGuild';

const { isOn } = useSuggestions();

const TILES = [
  { to: '/day', icon: '⏳', label: 'Meu dia' },
  { to: '/projects', icon: '📚', label: 'Projetos' },
  { to: '/chronicles', icon: '📖', label: 'Crônicas' },
] as const;

const uiGuild = useUiGuildStore();
const taskStore = useTaskStore();
const projectStore = useProjectStore();
const { hasNewChronicle } = useNewChronicle();
const { isIdle, display, config } = usePomodoro();
const focusMinutes = computed(() => Math.round(config.value.focusSeconds / 60));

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
  withoutArchivedOpenTasks(taskStore.tasks as any[], archivedProjectIds(projectStore.projects)),
);
const counts = computed(() => boardCounts(tasks.value));
const { nextStep } = useCognitiveSummary(tasks, toRef(projectStore, 'projects') as any, ref(7));
const urgent = computed(() => priorityBucket(nextStep.value?.priority) === 'high');
const nextDetail = computed(() => {
  const minutes = minutesText((nextStep.value?.task as any)?.pertExpectedMinutes);
  // sem outro motivo, o texto do guia ("próximo passo prioritário") repetiria o rótulo
  const reason = nextStep.value?.reason.startsWith('Próximo passo') ? '' : nextStep.value?.reason;
  return [minutes, reason].filter(Boolean).join(' · ') || 'prioridade';
});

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

<style scoped>
.hall-empty {
  margin: 8px 0 16px;
}

.hall-focus {
  margin: 4px 0 14px;
}

.hall-tiles {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.hall-ledger {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  min-height: 48px;
  margin-top: 6px;
  color: #dcc6a0;
  font: 400 0.88rem var(--font-guild-body);
  text-align: left;
}

.hall-ledger > span {
  font-size: 1.3rem;
}
</style>
