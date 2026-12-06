<!--
  Mural de Contratos da Guilda (/tasks; /task e /Task são apelidos da mesma página). A página é um wrapper fino com
  `definePageMeta({ layout: false })`; aqui fica a tela: cena pintada no desktop, diário no mobile.
-->
<template>
  <v-app class="mural-app">
    <div
      class="mural-viewport"
      :class="{ 'is-compact': layoutMode === 'journal', 'is-scene': layoutMode === 'scene' }"
      :style="boardVars"
    >
      <!-- fundo desfocado: cobre as sobras em telas mais largas que a arte (ultrawide 32:9) -->
      <img class="mural-backdrop" :src="backgroundUrl" alt="" aria-hidden="true" />

      <!-- ======== DESKTOP / TABLET DEITADO: quadro pintado com o kanban encaixado ======== -->
      <div
        v-if="layoutMode === 'scene'"
        ref="stageRef"
        class="mural-stage"
        :class="{ 'is-zoomed': zoomed }"
      >
        <img class="mural-bg" :src="backgroundUrl" alt="Mural de Contratos da Guilda" decoding="async" />
        <!-- objetos das laterais que reagem ao mouse (as imagens deles ficam sob as chamas) -->
        <MuralProps
          :torches="torches"
          :disabled="zoomed"
          @torch-hover="(side, hover) => (torches[side].hover = hover)"
          @torch-toggle="(side) => (torches[side].out = !torches[side].out)"
        />
        <MuralFlames :torches="torches" />

        <TaskMain
          layout="scene"
          :tasks="tasks"
          :allTasks="allTasks"
          :projects="projects"
          :project-filter="selectedProjectFilter"
          :type-filter="selectedTypeFilter"
          :priority-filter="selectedPriorityFilter"
          :view-mode="viewMode"
          :zoomed="zoomed"
          :initialZoomedTask="newlyCreatedTask"
          :isMobile="false"
          :create-button-width="createButtonWidth"
          @zoom-in="onZoomStart"
          @zoom-out="onZoomEnd"
          @remove-last-task="removeLastTask"
          @task-moved="handleTaskMoved"
          @task-created="handleTaskCreated"
        />

        <!-- HUD ancorado no palco -->
        <header class="mural-sign">
          <span class="sign-rope rope-left" aria-hidden="true"></span>
          <span class="sign-rope rope-right" aria-hidden="true"></span>
          <div class="sign-board">
            <span class="sign-icon" aria-hidden="true">⚔️</span>
            <div class="sign-text">
              <h1 class="sign-title">Mural de Contratos</h1>
              <!-- livro-caixa: mesmas contas do antigo StatsCard -->
              <span class="sign-subtitle sign-ledger">
                📜 {{ ledger.pending.count }} a cumprir · {{ ledger.pending.time }}
                <span class="ledger-sep" aria-hidden="true">✦</span>
                🏆 {{ ledger.completed.count }} cumpridas · {{ ledger.completed.time }}
              </span>
            </div>
            <button
              type="button"
              class="sign-sound"
              :title="isMuted ? 'Ativar efeitos sonoros' : 'Silenciar efeitos sonoros'"
              @click="toggleMute"
            >
              {{ isMuted ? '🔇' : '🔊' }}
            </button>
          </div>
        </header>

        <!-- ferramentas do mural: uma ripa de madeira pendurada, com os atalhos gravados -->
        <nav v-if="!zoomed" class="mural-tools" aria-label="Ferramentas do mural">
          <SettingsDialog :user-id="userId">
            <template #activator="{ props: dialogProps, open }">
              <button v-bind="dialogProps" type="button" class="tool-btn tool-reminders" @click="open">
                <span class="tool-ico" aria-hidden="true">🔔</span>
                <span class="tool-label">Lembretes</span>
                <span
                  v-if="habitsDueTodayCount"
                  class="filter-dot"
                  :title="`${habitsDueTodayCount} hábitos hoje`"
                  >{{ habitsDueTodayCount }}</span
                >
              </button>
            </template>
          </SettingsDialog>
          <AlertsMenu>
            <template #activator="{ props: menuProps, unreadCount }">
              <button v-bind="menuProps" type="button" class="tool-btn tool-alerts">
                <span class="tool-ico" aria-hidden="true">📯</span>
                <span class="tool-label">Alertas</span>
                <span v-if="unreadCount" class="filter-dot">{{ unreadCount }}</span>
              </button>
            </template>
          </AlertsMenu>
          <button
            type="button"
            class="tool-btn tool-filters"
            :class="{ 'has-active': activeFilterCount > 0 }"
            @click="filtersOpen = true"
          >
            <span class="tool-ico" aria-hidden="true">🎚️</span>
            <span class="tool-label">Filtros</span>
            <span v-if="activeFilterCount" class="filter-dot">{{ activeFilterCount }}</span>
          </button>
          <button type="button" class="tool-btn tool-search" @click="openSearch">
            <span class="tool-ico" aria-hidden="true">🔎</span>
            <span class="tool-label">Buscar <kbd class="search-kbd">/</kbd></span>
          </button>
          <button type="button" class="tool-btn tool-quick" @click="openQuickAdd">
            <span class="tool-ico" aria-hidden="true">✒️</span>
            <span class="tool-label">Rápida <kbd class="search-kbd">n</kbd></span>
          </button>
          <button type="button" class="tool-btn tool-plan" @click="openDayPlan">
            <span class="tool-ico" aria-hidden="true">📜</span>
            <span class="tool-label">Hoje <kbd class="search-kbd">h</kbd></span>
          </button>
        </nav>
      </div>

      <!-- ======== MOBILE / COMPACTO: diário de campo com abas de madeira ======== -->
      <div v-else-if="layoutMode === 'journal'" class="mural-journal">
        <header class="journal-sign">
          <NuxtLink
            to="/"
            class="journal-back"
            title="Retornar ao Saguão"
            aria-label="Retornar ao Saguão"
            >🏛️</NuxtLink
          >
          <div class="sign-board">
            <span class="sign-rope rope-left" aria-hidden="true"></span>
            <span class="sign-rope rope-right" aria-hidden="true"></span>
            <div class="sign-text">
              <h1 class="sign-title">Mural de Contratos</h1>
              <span class="sign-subtitle">{{ allTasks.length }} missões</span>
            </div>
          </div>
          <button
            type="button"
            class="journal-sound"
            :title="isMuted ? 'Ativar efeitos sonoros' : 'Silenciar efeitos sonoros'"
            @click="toggleMute"
          >
            {{ isMuted ? '🔇' : '🔊' }}
          </button>
        </header>

        <MuralStatsLedger inline class="journal-ledger" :tasks="allTasks" />

        <div class="journal-board">
          <TaskMain
            layout="journal"
            :tasks="tasks"
            :allTasks="allTasks"
            :projects="projects"
            :project-filter="selectedProjectFilter"
            :type-filter="selectedTypeFilter"
            :priority-filter="selectedPriorityFilter"
            :view-mode="viewMode"
            :zoomed="zoomed"
            :initialZoomedTask="newlyCreatedTask"
            :isMobile="true"
            @zoom-in="onZoomStart"
            @zoom-out="onZoomEnd"
            @remove-last-task="removeLastTask"
            @task-moved="handleTaskMoved"
            @task-created="handleTaskCreated"
          />
        </div>

        <!-- prancha inferior: novo contrato + filtros/lembretes -->
        <nav v-if="!zoomed" class="journal-plank" aria-label="Ações do mural">
          <button type="button" class="plank-btn plank-create" @click="handleTaskCreated">
            <span aria-hidden="true">✒️</span> Novo Contrato
          </button>
          <button type="button" class="plank-btn plank-plan" @click="openDayPlan">
            <span aria-hidden="true">📜</span> Hoje
          </button>
          <button type="button" class="plank-btn plank-quick" @click="openQuickAdd">
            <span aria-hidden="true">✒️</span> Rápida
          </button>
          <SettingsDialog :user-id="userId">
            <template #activator="{ props: dialogProps, open }">
              <button v-bind="dialogProps" type="button" class="plank-btn plank-reminders" @click="open">
                <span aria-hidden="true">🔔</span> Lembretes
                <span v-if="habitsDueTodayCount" class="filter-dot">{{ habitsDueTodayCount }}</span>
              </button>
            </template>
          </SettingsDialog>
          <AlertsMenu>
            <template #activator="{ props: menuProps, unreadCount }">
              <button v-bind="menuProps" type="button" class="plank-btn plank-alerts">
                <span aria-hidden="true">📯</span> Alertas
                <span v-if="unreadCount" class="filter-dot">{{ unreadCount }}</span>
              </button>
            </template>
          </AlertsMenu>
          <button type="button" class="plank-btn plank-search" @click="openSearch">
            <span aria-hidden="true">🔎</span> Buscar
          </button>
          <button
            type="button"
            class="plank-btn plank-filters"
            :class="{ 'has-active': activeFilterCount > 0 }"
            @click="filtersOpen = true"
          >
            <span aria-hidden="true">🎚️</span> Filtros
            <span v-if="activeFilterCount" class="filter-dot">{{ activeFilterCount }}</span>
          </button>
        </nav>
      </div>

      <!-- gaveta de filtros -->
      <transition name="drawer">
        <div v-if="filtersOpen" class="filter-drawer-scrim" @click.self="filtersOpen = false">
          <aside class="filter-drawer" aria-label="Filtros">
            <ScrollPanel title="Filtros" subtitle="do mural de contratos" @close="filtersOpen = false">
              <TaskSidebar
                variant="board"
                :projects="projects"
                :project-filter="selectedProjectFilter"
                :type-filter="selectedTypeFilter"
                :priority-filter="selectedPriorityFilter"
                @update:projectFilter="selectedProjectFilter = $event"
                @update:typeFilter="selectedTypeFilter = $event"
                @update:priorityFilter="selectedPriorityFilter = $event"
              />
            </ScrollPanel>
          </aside>
        </div>
      </transition>
    </div>
  </v-app>
</template>

<script setup lang="ts">
import { computed, ref, onMounted, onBeforeUnmount, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useTaskStore } from '~/stores/task';
import { useProjectStore } from '~/stores/project';
import useTaskHelpers, { pickDefaultProject } from '~/features/tasks/composables/useTaskHelpers';
import TaskMain from '~/features/tasks/components/layout/Main.vue';
import SettingsDialog from '~/features/settings/components/SettingsDialog.vue';
import AlertsMenu from '~/features/tasks/components/page/AlertsMenu.vue';
import { getUserId } from '~/composables/utils/userId';
import ScrollPanel from '~/components/ui/panels/ScrollPanel.vue';
import TaskSidebar from '~/features/tasks/components/layout/Sidebar.vue';
import MuralStatsLedger from '~/features/tasks/components/layout/MuralStatsLedger.vue';
import MuralFlames from '~/features/tasks/components/page/MuralFlames.vue';
import MuralProps from '~/features/tasks/components/page/MuralProps.vue';
import { litTorches } from '~/features/tasks/composables/useMuralProps';
import { summarizeTasks } from '~/features/tasks/composables/taskStats';
import { archivedProjectIds, withoutArchivedOpenTasks } from '~/features/tasks/composables/kanbanRules';
import { useGuildAudio } from '~/composables/audio/useGuildAudio';
import { useSettings } from '~/composables/useSettings';
import { useTaskFilterState } from '~/composables/utils/useTaskFilterState';
import { openSearch } from '~/composables/ui/useSearchPalette';
import { openQuickAdd, setQuickAddDefaultProject } from '~/composables/ui/useQuickAddDialog';
import { openDayPlan } from '~/composables/ui/useDayPlanDialog';
import { createDailyLog } from '~/composables/ui/browserNotify';
import { notifyDueHabits } from '~/features/tasks/composables/habitReminders';
import { TASKS_BG_URL, boardCssVars, isCompactMural } from '~/features/tasks/composables/useTasksScene';
import { zoomedPaperSize } from '~/features/tasks/composables/useZoomAnimation';

// Route
const route = useRoute();
const userId = computed(() => getUserId());

// Responsive: `scene` = quadro pintado (desktop/tablet deitado); `journal` = diário com abas.
// Só é decidido no cliente (null no SSR) para o HTML do servidor não divergir do da hidratação.
const layoutMode = ref<'scene' | 'journal' | null>(null);
const isMobile = computed(() => layoutMode.value === 'journal');
const viewportW = ref(1920);
const viewportH = ref(1080);
const viewMode = ref('kanban');

function checkMobile() {
  viewportW.value = window.innerWidth;
  viewportH.value = window.innerHeight;
  layoutMode.value = isCompactMural(viewportW.value, viewportH.value) ? 'journal' : 'scene';
}

// palco 16:9 (mesma conta do CSS de .mural-stage)
const stageWidth = computed(() => Math.min(viewportW.value, (viewportH.value * 16) / 9));
const createButtonWidth = computed(() =>
  Math.round(Math.min(320, Math.max(180, stageWidth.value * 0.15))),
);

const backgroundUrl = TASKS_BG_URL;
const ledger = computed(() => summarizeTasks(allTasks.value));
const boardVars = boardCssVars();
const filtersOpen = ref(false);
// tochas apagadas por um clique voltam acesas ao reabrir a tela
const torches = ref(litTorches());
const { isMuted, toggleMute } = useGuildAudio();

// Estado local
const zoomed = ref(false);
const activeIcon = ref('goal');
const newlyCreatedTask = ref(null); // Garante que o Board nunca inicie com zoom
const silenceHabitNotifications = ref(false);
const habitNotificationStateKey = 'secondbrain:habit-notifications:sent';
const habitSilenceStateKey = 'secondbrain:habit-notifications:silenced';

// Store
const taskStore = useTaskStore();
const tasks = ref([]);
const allTasks = ref([]); // All tasks including completed ones
const selectedProjectFilter = ref('');
const selectedTypeFilter = ref('');
const selectedPriorityFilter = ref('');
const { activeExtraCount } = useTaskFilterState();
const activeFilterCount = computed(
  () =>
    [selectedProjectFilter.value, selectedTypeFilter.value, selectedPriorityFilter.value].filter(Boolean)
      .length + activeExtraCount.value,
);

const habitsDueToday = computed(() => {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  return taskStore.tasks.filter((task) => {
    if (task?.microTaskType !== 'habit') return false;
    if (task?.isConcluded || task?.status === 'done') return false;
    if (!task?.deadline) return false;

    const deadline = new Date(task.deadline);
    if (Number.isNaN(deadline.getTime())) return false;
    deadline.setHours(0, 0, 0, 0);

    return deadline.getTime() === startOfToday.getTime();
  });
});

const habitsDueTodayCount = computed(() => {
  return taskStore.habitsDashboard?.dueTodayCount ?? habitsDueToday.value.length;
});

function loadHabitNotificationPreferences() {
  if (typeof window === 'undefined') return;
  silenceHabitNotifications.value = window.localStorage.getItem(habitSilenceStateKey) === 'true';
}

watch(silenceHabitNotifications, (value) => {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(habitSilenceStateKey, String(value));

  if (!value) {
    sendHabitBrowserNotifications();
  }
});

const habitLog = createDailyLog(habitNotificationStateKey);
const { effective: appSettings, ensureSettings } = useSettings();

function sendHabitBrowserNotifications() {
  // "Silenciar" das configurações vale para tudo; a chave local dos hábitos é um silêncio só deles
  const silenced = silenceHabitNotifications.value || appSettings.value.silenceNotifications;
  notifyDueHabits(habitsDueToday.value, habitLog, silenced);
}

async function refreshHabitsDashboard() {
  // as configurações vêm junto: sem elas não dá para saber se o usuário silenciou as notificações
  await Promise.all([
    taskStore.loadHabitsDashboard(selectedProjectFilter.value || undefined),
    ensureSettings(),
  ]);
  sendHabitBrowserNotifications();
}

onMounted(() => {
  newlyCreatedTask.value = null; // Garante que o Board nunca inicie com zoom
  loadHabitNotificationPreferences();
  checkMobile();
  window.addEventListener('resize', checkMobile);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', checkMobile);
});

async function loadInitialTasks() {
  await taskStore.loadTasks();
  syncFromStore();
}

// Cópias locais da store (o kanban recebe `allTasks`). Antes só eram refeitas no carregamento e
// depois de um arrasto: contrato criado/excluído/editado e o auto-refresh de 10 s não chegavam ao
// quadro até recarregar a página.
// Copia os arrays para o Vue ver a troca mesmo quando o Pinia muda itens no lugar. As tarefas abertas de projeto
// arquivado (ex.: ciclo encerrado no jogo, P-05) ficam fora do quadro.
function syncFromStore() {
  const onBoard = withoutArchivedOpenTasks(taskStore.tasks.slice(), archivedProjects.value);
  allTasks.value = onBoard;
  tasks.value = onBoard
    .filter((task) => task.isConcluded !== true)
    .sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime());
}

function handleTaskMoved() {
  // Kanban updates the store; resync local refs so props passed down update immediately.
  syncFromStore();
  void refreshHabitsDashboard();
}

// Lista trocada (auto-refresh) ou com outro tamanho (criar/excluir/próxima ocorrência de hábito).
// Durante o zoom não: a folha aberta não deve mudar por baixo da edição (sincroniza ao fechar).
// Adiado para uma macrotarefa: quem disparou a mudança (ex.: HabitPreview, que emite
// `complete-habit` depois do await) ainda está montado quando emite; se o cartão trocasse de
// coluna antes, o Vue descartaria o emit e o aviso "Hábito completado" sumiria.
let syncTimer: ReturnType<typeof setTimeout> | null = null;
watch(
  () => [taskStore.tasks, taskStore.tasks.length],
  () => {
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      syncTimer = null;
      if (!zoomed.value) syncFromStore();
    }, 0);
  },
);
onBeforeUnmount(() => {
  if (syncTimer) clearTimeout(syncTimer);
});

// Manipulação de zoom
// Zoom da cena: o palco escala e desloca para que a folha aberta fique no centro da tela (sem mostrar a borda
// do palco). O deslocamento é calculado antes de o Vue aplicar a classe, então o palco ainda está sem transform.
const stageRef = ref<HTMLElement | null>(null);
// o palco amplia na mesma proporção que o papel: 1.75 quando o papel era 3.25x o cartão (520 px de altura)
const STAGE_PER_PAPER = 1.75 / 2;
function onZoomStart(paperRect?: DOMRect | null) {
  zoomed.value = true;
  const stage = stageRef.value;
  if (!stage || !paperRect) return;
  const frame = stage.parentElement?.getBoundingClientRect();
  if (!frame) return;
  // quanto o papel ampliado é maior que o cartão na tela (a altura é a referência)
  const paperGain = zoomedPaperSize().h / paperRect.height;
  const ZOOM_SCALE = Math.max(1.4, Math.min(3, paperGain * STAGE_PER_PAPER));
  stage.style.setProperty('--zoom-s', ZOOM_SCALE.toFixed(3));
  const cx = frame.left + frame.width / 2;
  const cy = frame.top + frame.height / 2;
  const px = paperRect.left + paperRect.width / 2;
  const py = paperRect.top + paperRect.height / 2;
  // o ponto da folha, depois do scale em torno do centro, vai para o centro: t = -s * (P - C)
  // limitado para não mostrar a borda do palco (com s, o palco cobre o quadro de -(s-1)/2 a +(s-1)/2)
  const maxX = ((ZOOM_SCALE - 1) * stage.offsetWidth) / 2;
  const maxY = ((ZOOM_SCALE - 1) * stage.offsetHeight) / 2;
  const tx = Math.max(-maxX, Math.min(maxX, -ZOOM_SCALE * (px - cx)));
  const ty = Math.max(-maxY, Math.min(maxY, -ZOOM_SCALE * (py - cy)));
  stage.style.setProperty('--zoom-tx', `${tx.toFixed(1)}px`);
  stage.style.setProperty('--zoom-ty', `${ty.toFixed(1)}px`);
}
const onZoomEnd = () => {
  zoomed.value = false;
  newlyCreatedTask.value = null;
  // edições feitas na folha aberta (e o que chegou durante o zoom) aparecem no quadro ao fechar
  syncFromStore();
};

// Helpers
const { createNewTask } = useTaskHelpers();

function handleTaskCreated() {
  const task = createNewTask();
  // a tarefa nova nasce no projeto filtrado ou, sem filtro, no Cotidiano (tarefas avulsas, sem prazo de projeto)
  task.project = pickDefaultProject(selectedProjectFilter.value, projectStore.routineProject?._id);
  tasks.value.push(task);
  newlyCreatedTask.value = task;
  void refreshHabitsDashboard();
}

function removeLastTask(taskId) {
  tasks.value = tasks.value.filter((task) => (task._id || task.id) !== taskId);
}

const projectStore = useProjectStore();
const projects = computed(() => projectStore.projects);
const archivedProjects = computed(() => archivedProjectIds(projectStore.projects));
// um projeto arquivado ou desarquivado (ou a lista de projetos que chega depois das tarefas) refaz o quadro
watch(
  () => [...archivedProjects.value].sort().join(','),
  () => {
    if (!zoomed.value) syncFromStore();
  },
);

onMounted(async () => {
  newlyCreatedTask.value = null;

  const hasCachedTasks = taskStore.tasks.length > 0;
  if (hasCachedTasks) {
    syncFromStore();
  }

  const tasksReady = hasCachedTasks ? taskStore.loadTasks() : loadInitialTasks();
  const projectsReady =
    projectStore.projects.length > 0 ? Promise.resolve() : projectStore.loadProjects();
  void refreshHabitsDashboard();
  // o Cotidiano é criado na primeira vez; depois de carregar a lista, para não duplicar a busca
  void Promise.resolve(projectsReady).then(() => projectStore.ensureRoutineProject());

  if (!hasCachedTasks) {
    await tasksReady;
  }

  // Deep link de tarefa (?taskId=...): localizar a tarefa correspondente em allTasks e abrir no zoom
  if (route.query.taskId) {
    const targetId = String(route.query.taskId);
    const taskList = allTasks.value.length > 0 ? allTasks.value : taskStore.tasks;
    const match = taskList.find((t: any) => String(t._id || t.id) === targetId);
    if (match) {
      newlyCreatedTask.value = match;
      zoomed.value = true;
    }
  }
});

watch(
  () => route.query.taskId,
  (newTaskId) => {
    if (newTaskId) {
      const targetId = String(newTaskId);
      const taskList = allTasks.value.length > 0 ? allTasks.value : taskStore.tasks;
      const match = taskList.find((t: any) => String(t._id || t.id) === targetId);
      if (match) {
        newlyCreatedTask.value = match;
        zoomed.value = true;
      }
    } else if (zoomed.value) {
      zoomed.value = false;
      newlyCreatedTask.value = null;
    }
  },
);

// A tarefa rápida cai no projeto filtrado quando a frase não cita um
watch(
  () => selectedProjectFilter.value || projectStore.routineProject?._id,
  (id) => setQuickAddDefaultProject(id),
  { immediate: true },
);

watch(selectedProjectFilter, () => {
  void refreshHabitsDashboard();
});
</script>

<style scoped src="./TasksMural.css"></style>
