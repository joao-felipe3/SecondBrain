<!--
  Saguão no celular: a cena fica na metade de cima, só para ver; embaixo, o que importa agora (o próximo passo e
  começar o foco nele) e os caminhos que não estão na barra. No computador é o `HallRoom.vue`, a cena inteira.
-->
<template>
  <PhoneRoom art="hall" :title="today" tall>
    <PhoneHeroBanner />

    <h2 v-if="nextStep" class="hall-section-label">Missão em destaque</h2>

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
      <PhoneIcon name="focus" :size="18" />
      <span>{{ isIdle ? `Começar foco de ${focusMinutes} min` : `Voltar ao foco · ${display}` }}</span>
    </button>

    <nav class="hall-tiles" aria-label="Outras salas">
      <NuxtLink
        v-for="tile in TILES"
        :key="tile.to"
        :to="tile.to"
        class="ph-tile"
        :class="{ 'has-news': tile.to === '/chronicles' && hasNewChronicle }"
      >
        <PhoneIcon :name="tile.icon" :size="22" />
        {{ tile.to === '/chronicles' && hasNewChronicle ? 'Nova crônica!' : tile.label }}
      </NuxtLink>
    </nav>

    <!-- a folha do balcão: sequência, contas e XP -->
    <button type="button" class="hall-ledger" @click="uiGuild.openReceptionModal()">
      <span class="hall-ledger-text">
        <PhoneIcon name="mural" :size="17" class="hall-ledger-icon" />
        {{ counts.todo }} a cumprir · {{ counts.doing }} em combate · {{ counts.done }}
        {{ counts.done === 1 ? 'vitória' : 'vitórias' }}
      </span>
      <span class="hall-ledger-arrow" aria-hidden="true">›</span>
    </button>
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
  { to: '/day', icon: 'day', label: 'Meu dia' },
  { to: '/projects', icon: 'projects', label: 'Projetos' },
  { to: '/chronicles', icon: 'chronicles', label: 'Crônicas' },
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
  withoutArchivedOpenTasks(taskStore.tasks, archivedProjectIds(projectStore.projects)),
);
const counts = computed(() => boardCounts(tasks.value));
const { nextStep } = useCognitiveSummary(tasks, toRef(projectStore, 'projects'), ref(7));
const urgent = computed(() => priorityBucket(nextStep.value?.priority) === 'high');
const nextDetail = computed(() => {
  const minutes = minutesText(nextStep.value?.task?.pertExpectedMinutes);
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
.hall-section-label {
  margin: 4px 2px 6px;
  color: #e4c485;
  font: 600 0.76rem/1.2 var(--font-guild-body);
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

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

.ph-tile.has-news {
  border-color: #f2c97d;
  box-shadow:
    inset 0 1px 0 rgba(255, 228, 178, 0.28),
    0 0 12px rgba(242, 201, 125, 0.32);
  color: #ffe7b0;
}

.hall-ledger {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  min-height: 48px;
  margin-top: 12px;
  padding: 0 14px;
  border: 1px solid rgba(196, 148, 80, 0.36);
  border-radius: 10px;
  background: linear-gradient(180deg, rgba(54, 33, 20, 0.9), rgba(31, 18, 10, 0.92));
  color: #e8d3ab;
  font: 500 0.85rem var(--font-guild-body);
  text-align: left;
}

.hall-ledger-text {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.hall-ledger-icon {
  color: #f2c97d;
}

.hall-ledger-arrow {
  color: #f2c97d;
  font-size: 1.35rem;
  line-height: 1;
}
</style>
