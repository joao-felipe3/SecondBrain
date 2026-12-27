<!--
  Saguão no celular com hierarquia leve e respirável: cena animada real da taverna (HUD translúcido
  compacto, Vigília discreta, balão da Mestra Agda só ao tocar nela e saudação sobre degradê suave)
  + grimório aberto de couro e pergaminho deslizando sobre a cena ao rolar, com Missão em Destaque
  sem moldura dupla, prévia enxuta de A Seguir no Mural e campo leve de Anotação rápida.
-->
<template>
  <div
    class="phone-room is-hall-scene"
    :class="[`is-${timeMood}`, { 'is-scene-expanded': sceneExpanded }]"
    :style="{ '--hall-scroll': `${scrollY}px` }"
  >
    <div ref="scrollEl" class="hall-stage-scroll" @scroll.passive="onStageScroll">
      <header class="hall-scene">
        <PhoneHallStage />

        <div class="hall-top-hud">
          <span class="scene-orb-spacer" aria-hidden="true" />

          <PhoneHeroBanner />

          <button
            v-if="monitoring.isEnabled.value"
            type="button"
            class="scene-orb is-vigil"
            :class="vigilDotClass"
            :aria-label="vigilAriaLabel"
            @click="monitoring.openDrawer()"
          >
            <span class="vigil-ring" aria-hidden="true">
              <PhoneHallChromeOrn kind="vigil-frame" class="vigil-frame" />
              <PhoneIcon name="vigil" :size="18" class="vigil-eye" />
              <span class="vigil-dot" :class="vigilDotClass" />
            </span>
          </button>
          <span v-else class="scene-orb-spacer" aria-hidden="true" />
        </div>

        <Transition name="agda-pop">
          <button
            v-if="agdaOpen"
            type="button"
            class="hall-agda-bubble"
            aria-label="Abrir registro do balcão da Mestra Agda"
            @click="openReceptionFromAgda"
          >
            <span>{{ agdaLine }}</span>
            <em class="agda-bubble-cta">Ver registro ›</em>
          </button>
        </Transition>

        <button
          type="button"
          class="hall-desk-hit"
          :aria-expanded="agdaOpen"
          aria-label="Falar com a Mestra Agda no balcão"
          @click="agdaOpen = !agdaOpen"
        />

        <div class="hall-scene-greet">
          <span class="hall-greeting">{{ greeting }}</span>
          <h1 class="hall-date">{{ today }}</h1>
        </div>
      </header>

      <main class="hall-clipboard">
        <button
          type="button"
          class="grimoire-toggle"
          :class="{ 'is-expanded': sceneExpanded }"
          :aria-expanded="!sceneExpanded"
          :aria-label="sceneExpanded ? 'Abrir grimório de missões' : 'Expandir cena da guilda'"
          @click="toggleSceneExpanded"
        >
          <PhoneHallFiligree kind="grimoire-clasp" />
        </button>

        <PhoneHallFiligree
          v-for="corner in CORNERS"
          :key="`book-${corner}`"
          kind="book-corner"
          class="book-corner"
          :class="corner"
        />

        <div class="clipboard-page">
          <PhoneHallFiligree
            v-for="corner in CORNERS"
            :key="`page-${corner}`"
            kind="page-corner"
            class="page-corner"
            :class="corner"
          />

          <div class="hall-section-row">
            <span class="hall-heading-icon">
              <PhoneIcon name="mural" :size="14" tone="ink" />
              <h2 v-if="nextStep" class="hall-section-label">Missão em destaque</h2>
              <span v-else class="hall-section-label">Mural da guilda</span>
            </span>
            <PhoneHallFiligree kind="section-scroll" class="section-scroll" />
            <span class="section-flourish" aria-hidden="true" />
          </div>

          <section class="hall-mission-frame" aria-label="Missão em destaque">
            <PhoneHallFiligree
              v-for="corner in CORNERS"
              :key="`plaque-${corner}`"
              kind="book-corner"
              class="plaque-corner"
              :class="corner"
            />
            <NuxtLink
              v-if="nextStep"
              :to="`/tasks?taskId=${nextStep.taskId}`"
              class="ph-card hall-next-card"
            >
              <span class="ph-card-text">
                <span class="mission-top-row">
                  <span class="mission-tags">
                    <span class="hall-pill is-priority" :class="{ 'is-high': urgent }">
                      P{{ nextStep.priority }}
                    </span>
                    <span v-if="isLateNext" class="hall-pill is-late">
                      <span>Atrasada</span>
                      <PhoneHallSeals kind="late-seal" class="late-seal-orn" />
                    </span>
                  </span>
                  <span v-if="gameOn && nextReward" class="hall-reward-text">
                    <span>+{{ nextReward.xp }} XP</span>
                    <template v-if="nextReward.coins">
                      <span>· +{{ nextReward.coins }}</span>
                      <PhoneIcon name="coin" :size="11" tone="amber" />
                    </template>
                  </span>
                </span>

                <span class="ph-card-title">{{ nextStep.name }}</span>

                <span class="ph-card-meta">
                  <span v-if="nextMinutes" class="hall-meta-time">
                    <PhoneIcon name="clock" :size="13" tone="amber" />
                    <span>{{ nextMinutes }}</span>
                  </span>
                  <span v-else class="hall-meta-time">{{ nextFallbackReason }}</span>
                </span>
              </span>
            </NuxtLink>
            <p v-else-if="isOn('next-step')" class="hall-empty">
              Nenhuma missão aberta. O mural espera o próximo contrato.
            </p>

            <div class="hall-focus-row">
              <button type="button" class="hall-focus-banner hall-focus" @click="onFocus">
                <span class="focus-plate">
                  <span class="focus-sheen" aria-hidden="true" />
                  <PhoneHallFiligree kind="focus-cap" class="focus-cap is-left" />
                  <PhoneHallFiligree kind="focus-cap" class="focus-cap is-right" />
                  <PhoneHallFiligree kind="focus-crest" class="focus-crest is-top" />
                  <PhoneHallFiligree kind="focus-crest" class="focus-crest is-bottom" />
                  <span class="focus-content">
                    <PhoneIcon name="focus" :size="15" tone="light" />
                    <span>{{
                      isIdle ? `Iniciar Foco · ${focusMinutes} min` : `Voltar ao foco · ${display}`
                    }}</span>
                  </span>
                </span>
              </button>
            </div>
          </section>

          <section v-if="openBoardTasks.length" class="hall-queue" aria-label="A seguir no mural">
            <div class="hall-section-row is-queue">
              <h2 class="hall-section-label">A seguir no mural</h2>
              <PhoneHallFiligree kind="section-scroll" class="section-scroll" />
              <span class="section-flourish" aria-hidden="true" />
              <NuxtLink to="/tasks" class="hall-see-all">
                Ver tudo ({{ openBoardTasks.length }}) ›
              </NuxtLink>
            </div>

            <div v-if="queuePreview.length" class="hall-queue-list">
              <NuxtLink
                v-for="item in queuePreview"
                :key="item.id"
                :to="`/tasks?taskId=${item.id}`"
                class="hall-queue-strip"
              >
                <span class="queue-bar" :class="`is-${item.urgency}`" aria-hidden="true">
                  <PhoneHallSeals kind="queue-seal" :tone="item.urgency" />
                </span>
                <span class="queue-text">
                  <span class="queue-name">{{ item.name }}</span>
                  <span class="queue-meta" :class="{ 'is-late': item.late }">
                    {{ item.primaryMeta }}
                  </span>
                </span>
                <svg class="queue-arrow" viewBox="0 0 16 16" aria-hidden="true">
                  <path
                    d="M6 3.2 10.8 8 6 12.8"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.8"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </NuxtLink>
            </div>
            <p v-else class="hall-queue-rest">Nenhuma outra missão na fila imediata.</p>
          </section>

          <button
            v-if="brainDump.isEnabled.value"
            type="button"
            class="hall-capture-strip"
            @click="brainDump.toggleOpen(true)"
          >
            <PhoneIcon name="note" :size="15" tone="ink" />
            <span>Anotação rápida...</span>
          </button>
        </div>
      </main>
    </div>
    <GuildReceptionDesk />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, toRef } from 'vue';
import PhoneIcon from '~/components/phone/PhoneIcon.vue';
import GuildReceptionDesk from '~/features/hall/components/GuildReceptionDesk.vue';
import PhoneHallChromeOrn from '~/features/hall/components/PhoneHallChromeOrn.vue';
import PhoneHallFiligree from '~/features/hall/components/PhoneHallFiligree.vue';
import PhoneHallSeals from '~/features/hall/components/PhoneHallSeals.vue';
import PhoneHallStage from '~/features/hall/components/PhoneHallStage.vue';
import PhoneHeroBanner from '~/features/hall/components/PhoneHeroBanner.vue';
import { isTaskLate } from '~/features/tasks/composables/cardAccents';
import { archivedProjectIds, withoutArchivedOpenTasks } from '~/features/tasks/composables/kanbanRules';
import { dueText, estimateTaskReward, minutesText } from '~/features/tasks/composables/taskRow';
import { useCognitiveSummary } from '~/features/tasks/composables/useCognitiveSummary';
import { useBrainDump } from '~/composables/useBrainDump';
import { useGameOn } from '~/composables/useGameSwitch';
import { useMonitoring } from '~/composables/useMonitoring';
import { playTask } from '~/composables/usePlayTask';
import { usePomodoro } from '~/composables/usePomodoro';
import { useSuggestions } from '~/composables/useSuggestions';
import { enterFocusMode } from '~/composables/ui/useFocusMode';
import { openFocusPanel } from '~/composables/ui/useFocusPanel';
import { isTaskDone } from '~/composables/utils/taskDates';
import { priorityBucket } from '~/composables/utils/taskFilters';
import { isWaiting } from '~/composables/utils/waiting';
import { useProjectStore } from '~/stores/project';
import { useTaskStore } from '~/stores/task';
import { useUiGuildStore } from '~/stores/uiGuild';

const CORNERS = ['is-tl', 'is-tr', 'is-bl', 'is-br'] as const;

const { isOn } = useSuggestions();
const gameOn = useGameOn();
const brainDump = useBrainDump();
const monitoring = useMonitoring();
const uiGuild = useUiGuildStore();
const taskStore = useTaskStore();
const projectStore = useProjectStore();
const { isIdle, display, config } = usePomodoro();
const focusMinutes = computed(() => Math.round(config.value.focusSeconds / 60));

const scrollEl = ref<HTMLElement | null>(null);
const scrollY = ref(0);
const agdaOpen = ref(false);
const sceneExpanded = ref(false);
function onStageScroll(event: Event) {
  scrollY.value = Math.min(180, Math.max(0, (event.target as HTMLElement).scrollTop));
}
function toggleSceneExpanded() {
  sceneExpanded.value = !sceneExpanded.value;
  if (sceneExpanded.value) {
    scrollY.value = 0;
    scrollEl.value?.scrollTo?.({ top: 0, behavior: 'smooth' });
  }
}
function openReceptionFromAgda() {
  agdaOpen.value = false;
  uiGuild.openReceptionModal();
}

const vigilDotClass = computed(() => {
  if (monitoring.isPaused.value) return 'is-paused';
  if (monitoring.promptDue.value) return 'is-due';
  return 'is-active';
});
const vigilAriaLabel = computed(() => {
  if (monitoring.isPaused.value) return 'Vigília pausada — abrir configurações';
  if (monitoring.promptDue.value) return 'Vigília aguardando check-in';
  return 'Vigília ativa — abrir configurações';
});

const timeMood = computed<'morning' | 'afternoon' | 'night'>(() => {
  const hour = new Date().getHours();
  if (hour < 12) return 'morning';
  if (hour < 18) return 'afternoon';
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

const agdaLine = computed(() => {
  if (!isIdle.value) return 'Bom foco! O mural guarda seu lugar.';
  if (!gameOn.value) return 'Tudo pronto para o próximo passo.';
  return 'Que a guilda guie sua jornada, Aventureiro.';
});

const today = computed(() => {
  const text = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date());
  return (text.charAt(0).toUpperCase() + text.slice(1)).replace('-feira', '');
});

const archivedIds = computed(() => archivedProjectIds(projectStore.projects));

/** as mesmas missões do mural: sem as abertas de projeto arquivado */
const tasks = computed(() => withoutArchivedOpenTasks(taskStore.tasks, archivedIds.value));
const openBoardTasks = computed(() =>
  tasks.value.filter(
    (t) =>
      !isTaskDone(t) &&
      !isWaiting(t) &&
      !(t.recurringRule && t.isRecurringInstance === false && !t.parentRecurringId),
  ),
);

const { nextStep } = useCognitiveSummary(tasks, toRef(projectStore, 'projects'), ref(7));
const urgent = computed(() => priorityBucket(nextStep.value?.priority) === 'high');
const isLateNext = computed(() => (nextStep.value ? isTaskLate(nextStep.value.task) : false));
const nextMinutes = computed(() => minutesText(nextStep.value?.task?.pertExpectedMinutes));
const nextReward = computed(() => estimateTaskReward(nextStep.value?.task));
const nextFallbackReason = computed(() => nextStep.value?.reason || 'Próximo passo');

function urgencyLevel(late: boolean, due: string): 'late' | 'soon' | 'future' {
  if (late) return 'late';
  if (due === 'Hoje' || due === 'Amanhã') return 'soon';
  return 'future';
}

const queuePreview = computed(() => {
  const featuredId = nextStep.value?.taskId;
  return openBoardTasks.value
    .filter((t) => String(t._id ?? t.id ?? '') && String(t._id ?? t.id) !== featuredId)
    .sort((a, b) => Number(b.priority ?? 1) - Number(a.priority ?? 1))
    .slice(0, 3)
    .map((t) => {
      const late = isTaskLate(t);
      const due = dueText(t);
      const mins = minutesText(t.pertExpectedMinutes);
      const primaryMeta = late
        ? due !== 'Sem prazo'
          ? due
          : 'Atrasada'
        : due !== 'Sem prazo'
          ? due
          : mins || 'No mural';
      return {
        id: String(t._id ?? t.id),
        name: t.name,
        urgency: urgencyLevel(late, due),
        late,
        primaryMeta,
      };
    });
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

<style scoped src="./PhoneHall.css"></style>
