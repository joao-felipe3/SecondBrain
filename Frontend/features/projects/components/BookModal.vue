<template>
  <v-row
    no-gutters
    v-if="isOpen || isClosing"
    :class="[
      'book-modal-overlay',
      { 'is-closing': isClosing, 'is-instant': instant || isPhone, 'is-phone-book': isPhone },
      halves ? `is-half-${half}` : '',
      { 'is-page-view': pageView },
    ]"
    :role="isPhone ? 'dialog' : undefined"
    :aria-modal="isPhone ? 'true' : undefined"
    :aria-label="isPhone ? bookTitle : undefined"
    @click="onBackdrop"
  >
    <v-container class="container" @click.stop>
      <!-- No celular: uma folha por vez, na altura toda, com a fita das etapas em cima e os botões embaixo -->
      <PhoneBookHead
        v-if="isPhone"
        :title="headTitle"
        :sub="headSub"
        :halves="halves?.labels"
        :half="half"
        :page="pageView"
        @half="half = $event"
        :back-label="hasIndex && !atIndex ? 'Voltar ao índice' : undefined"
        :current="currentIndex"
        :unlocked="unlockedIndex"
        @close="leaveBook"
        @go="jumpTo"
      >
        <template #side>
          <button
            v-if="editing && project?._id"
            type="button"
            class="ph-icon-btn"
            aria-label="Excluir projeto"
            @click="showDeleteDialog = true"
          >
            <Trash2 :size="20" />
          </button>
        </template>
      </PhoneBookHead>
      <PhoneBookIndex v-if="atIndex" :project="renderProject as Project" @open="openChapter" />
      <button
        v-if="!isPhone"
        class="icon-floating-close"
        @click="closeModal"
        aria-label="Fechar modal"
        tabindex="0"
      >
        <X :size="22" />
      </button>
      <button
        v-if="!isPhone"
        class="nav-arrow nav-prev"
        :disabled="atStart"
        @click="go(-1)"
        aria-label="Página anterior"
      >
        ◀
      </button>

      <v-row v-if="!isPhone" class="magic-layer" aria-hidden="true">
        <v-sheet
          v-for="s in sparkles"
          class="sparkle"
          :key="s.id"
          :style="{
            left: s.x + '%',
            top: s.y + '%',
            animationDelay: s.delay + 'ms',
            animationDuration: s.duration + 'ms',
            '--spark-size': s.size + 'px',
            '--spark-hue': s.hue,
          }"
        ></v-sheet>
      </v-row>

      <v-row v-show="!atIndex" class="sprite-wrapper" no-gutters align="center" style="min-height: 60vh">
        <v-col class="d-flex justify-center">
          <v-sheet class="book" elevation="2" color="transparent">
            <v-sheet v-if="!isPhone" class="sprite" elevation="0" color="transparent"></v-sheet>
            <div ref="carouselEl" class="carousel" :style="{ '--slides': `${TOTAL_SLIDES}` }">
              <v-sheet
                :class="['carousel-item', { active: currentIndex === 0 }]"
                elevation="0"
                color="transparent"
                ><GeneralInfoPage
                  v-if="isOpened(0)"
                  :project="renderProject || {}"
                  :editing="editing"
                  :active="currentIndex === 0"
                  @project-changed="reloadProject"
                  @update-field="updateField"
                  @go-to="goToChapter"
              /></v-sheet>
              <v-sheet
                :class="['carousel-item', { active: currentIndex === 1 }]"
                elevation="0"
                color="transparent"
                ><SmartObjectivesPage
                  v-if="isOpened(1)"
                  :project="renderProject || {}"
                  :editing="editing"
                  @update-field="updateField"
                  @smart-objective-updated="reloadProject"
                  @go-to="goToChapter"
              /></v-sheet>
              <v-sheet
                :class="['carousel-item', { active: currentIndex === 2 }]"
                elevation="0"
                color="transparent"
                ><WBSPage
                  v-if="isOpened(2)"
                  :project="renderProject || {}"
                  :editing="editing"
                  @wbs-updated="reloadProject"
              /></v-sheet>
              <v-sheet
                :class="['carousel-item', { active: currentIndex === 3 }]"
                elevation="0"
                color="transparent"
                ><RTMPage v-if="isOpened(3)" :project="renderProject as Project" :editing="editing"
              /></v-sheet>
              <v-sheet
                :class="['carousel-item', { active: currentIndex === 4 }]"
                elevation="0"
                color="transparent"
                ><CriticalPathPage
                  v-if="isOpened(4)"
                  :project="renderProject || {}"
                  :editing="editing"
                  @update-field="updateField"
              /></v-sheet>
              <v-sheet
                :class="['carousel-item', { active: currentIndex === 5 }]"
                elevation="0"
                color="transparent"
                ><DependencyMapPage
                  v-if="isOpened(5)"
                  :project="renderProject as Project"
                  :editing="editing"
              /></v-sheet>
              <v-sheet
                :class="['carousel-item', { active: currentIndex === 6 }]"
                elevation="0"
                color="transparent"
                ><WaveSchedulePage
                  v-if="isOpened(6)"
                  :project="renderProject as Project"
                  :editing="editing"
              /></v-sheet>
              <v-sheet
                :class="['carousel-item', { active: currentIndex === 7 }]"
                elevation="0"
                color="transparent"
                ><RiskPage v-if="isOpened(7)" :project="renderProject as Project" :editing="editing"
              /></v-sheet>
              <v-sheet
                :class="['carousel-item', { active: currentIndex === 8 }]"
                elevation="0"
                color="transparent"
                ><YearlyGoalsPage
                  v-if="isOpened(8)"
                  :project="renderProject as Project"
                  :editing="editing"
              /></v-sheet>
              <v-sheet
                :class="['carousel-item', { active: currentIndex === 9 }]"
                elevation="0"
                color="transparent"
                ><MaterialsPage
                  v-if="isOpened(9)"
                  :project="renderProject as Project"
                  :editing="editing"
              /></v-sheet>
              <v-sheet
                :class="['carousel-item', { active: currentIndex === 10 }]"
                elevation="0"
                color="transparent"
                ><ProjectChatPage
                  v-if="isOpened(10)"
                  :project="renderProject as Project"
                  :editing="editing"
              /></v-sheet>
            </div>
          </v-sheet>
        </v-col>
      </v-row>

      <button
        v-if="!isPhone"
        class="nav-arrow nav-next"
        :disabled="atEnd || lockReason !== null"
        :title="lockMessage ?? undefined"
        @click="go(1)"
        aria-label="Próxima página"
      >
        ▶
      </button>

      <p v-if="lockMessage" class="creation-lock-hint" role="status" aria-live="polite">
        {{ lockMessage }}
      </p>

      <footer v-if="isPhone && !atIndex" class="book-foot" :class="{ 'is-pair': hasIndex && !editing }">
        <button v-if="editing" type="button" @click="leaveEdit">Cancelar</button>
        <button v-else-if="hasIndex" type="button" @click="leaveBook">‹ Índice</button>
        <button v-else type="button" :disabled="atStart" @click="go(-1)">‹ Anterior</button>
        <button v-if="editing" type="button" :disabled="saving || !isValid" @click="saveEdit">
          {{ saving ? 'Salvando…' : 'Salvar' }}
        </button>
        <button v-else type="button" @click="startEdit">Editar</button>
        <button
          v-if="!hasIndex || editing"
          type="button"
          class="is-main"
          :disabled="atEnd || lockReason !== null"
          @click="go(1)"
        >
          Próxima ›
        </button>
      </footer>

      <div class="actions-bar" v-else-if="!isPhone && project">
        <template v-if="!editing">
          <button class="action-btn" @click="startEdit" aria-label="Editar projeto" tabindex="0">
            Editar
          </button>
          <button
            class="action-btn danger"
            @click="showDeleteDialog = true"
            aria-label="Excluir projeto"
            tabindex="0"
          >
            Excluir
          </button>
        </template>
        <template v-else>
          <button class="action-btn" @click="cancelEdit" aria-label="Cancelar edição" tabindex="0">
            Cancelar
          </button>
          <button
            class="action-btn primary"
            :disabled="saving || !isValid"
            @click="saveEdit"
            aria-label="Salvar alterações"
            tabindex="0"
          >
            <span v-if="!saving">Salvar</span>
            <span v-else>Salvando…</span>
          </button>
        </template>
      </div>
    </v-container>

    <!-- Delete Confirmation Dialog -->
    <DeleteProjectDialog
      v-model="showDeleteDialog"
      :projectName="project?.name || ''"
      :taskCount="taskCount"
      @confirm="confirmDelete"
    />
  </v-row>
</template>

<script setup lang="ts">
import { Trash2, X } from 'lucide-vue-next';
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick, toRef } from 'vue';
import GeneralInfoPage from '~/features/projects/components/pages/GeneralInfoPage.vue';
import SmartObjectivesPage from '~/features/projects/components/pages/SmartObjectivesPage.vue';
import WBSPage from '~/features/projects/components/pages/WBSPage.vue';
import CriticalPathPage from '~/features/projects/components/pages/CriticalPathPage.vue';
import RTMPage from '~/features/projects/components/pages/RTMPage.vue';
import RiskPage from '~/features/projects/components/pages/RiskPage.vue';
import WaveSchedulePage from '~/features/projects/components/pages/WaveSchedulePage.vue';
import DependencyMapPage from '~/features/projects/components/pages/DependencyMapPage.vue';
import YearlyGoalsPage from '~/features/projects/components/pages/YearlyGoalsPage.vue';
import MaterialsPage from '~/features/projects/components/pages/MaterialsPage.vue';
import ProjectChatPage from '~/features/projects/components/pages/ProjectChatPage.vue';
import PhoneBookHead from '~/features/projects/components/PhoneBookHead.vue';
import PhoneBookIndex from '~/features/projects/components/PhoneBookIndex.vue';
import { deadlineSeal, toListItem } from '~/features/projects/composables/useProjectList';
import DeleteProjectDialog from '~/features/projects/components/dialogs/DeleteProjectDialog.vue';
import { useApiResource, useApi } from '~/composables/api';
import { apiErrorMessage } from '~/composables/api/http';
import type { PropType } from 'vue';
import { useCarousel } from '~/features/projects/composables/useCarousel';
import {
  unlockedPageIndex,
  creationLockReason,
  CREATION_LOCK_MESSAGES,
} from '~/features/projects/composables/useProjectCreationGate';
import {
  BOOK_HALVES,
  chapterIndex,
  GRIMOIRE_CHAPTERS,
} from '~/features/projects/composables/useGrimoireBook';
import { useSparkles } from '~/features/projects/composables/useSparkles';
import { askConfirm } from '~/composables/ui/useConfirm';
import { notify } from '~/composables/ui/useNotice';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import { provideBookSavers } from '~/features/projects/composables/useBookSavers';
import { useProjectEditing, getProjectId } from '~/features/projects/composables/useProjectEditing';
import type { Project } from '~/models/Project';

const CLOSE_ANIM_MS = 800;
const TOTAL_SLIDES = 11;

const props = defineProps({
  isOpen: { type: Boolean, default: false },
  project: { type: Object as PropType<Project | null>, default: null },
  startInEdit: { type: Boolean, default: false },
  focusedSlide: { type: Number, default: 0 },
  /** Abre direto, sem a animação de entrada (ex.: vindo da visualização, onde o livro já estava aberto) */
  instant: { type: Boolean, default: false },
});
// 'updated' = edição salva (a página fecha o livro); 'refreshed' = dados recarregados com o livro aberto.
const emit = defineEmits(['close', 'updated', 'refreshed', 'deleted']);

// State
const isClosing = ref(false);
let closeTimeout: number | null = null;

const api = useApiResource<Project>('/projects');
const { saveAll: saveAllPages } = provideBookSavers();

const { carouselEl, currentIndex, atStart, atEnd, go, jumpTo, updateIndex, attach, detach, reset } =
  useCarousel(TOTAL_SLIDES);
const { sparkles, createSparkles, clearSparkles } = useSparkles();
const projectRef = toRef(props, 'project');
const {
  editing,
  saving,
  draft,
  displayProject,
  isValid,
  startEdit: startEditInner,
  cancelEdit: cancelEditInner,
  updateField,
  reset: resetEditing,
} = useProjectEditing(projectRef);

const renderProject = computed(() => {
  const project = displayProject.value;
  if (!project) return null;

  const smartObjective = project.smartObjective;
  const hasSmartObjective = Boolean(
    smartObjective &&
    (smartObjective.summary?.trim() ||
      smartObjective.specific?.trim() ||
      smartObjective.measurable?.trim() ||
      smartObjective.achievable?.trim() ||
      smartObjective.relevant?.trim() ||
      smartObjective.temporal?.trim() ||
      (Array.isArray(smartObjective.risks) && smartObjective.risks.length > 0) ||
      Number.isFinite(Number(smartObjective.weeklyHours))),
  );

  return {
    ...project,
    smartObjective: hasSmartObjective ? smartObjective : null,
  };
});

// Criação: cada página só libera a próxima depois de preenchida (ver useProjectCreationGate)
const gateInput = computed(() => ({
  isCreating: editing.value && !getProjectId(props.project),
  name: draft.value?.name,
  smartSummary: draft.value?.smartObjective?.summary,
  lastIndex: TOTAL_SLIDES - 1,
}));
const unlockedIndex = computed(() => unlockedPageIndex(gateInput.value));
const lockReason = computed(() => creationLockReason(currentIndex.value, gateInput.value));
const lockMessage = computed(() => (lockReason.value ? CREATION_LOCK_MESSAGES[lockReason.value] : null));

// Bloqueia também gestos e rolagem: se a página passar do limite, volta para o último liberado
watch(currentIndex, (index) => {
  const allowed = unlockedIndex.value;
  // jumpTo é absoluto; go() soma ao índice atual e empurraria o livro ainda mais para frente
  if (gateInput.value.isCreating && index > allowed) jumpTo(allowed);
});

/** no celular, a folha à vista das etapas que têm duas */
const half = ref(0);
// síncrono: quem pede uma folha (o atalho) escolhe depois que a etapa mudou
watch(
  currentIndex,
  (index) => (half.value = BOOK_HALVES[GRIMOIRE_CHAPTERS[index]?.id ?? '']?.start ?? 0),
  { flush: 'sync' },
);

/** Atalho de uma página para outra (ex.: "Corrigir" na capa) */
const goToChapter = (id: string, wantedHalf?: number) => {
  const index = chapterIndex(id);
  if (index < 0) return;
  jumpTo(index);
  half.value = wantedHalf ?? BOOK_HALVES[id]?.start ?? 0;
};

// Editing wrappers glue to props
const startEdit = () => startEditInner(props.project);
const cancelEdit = () => cancelEditInner();

// ---------- celular ----------
const { isPhone } = usePhoneLayout();
const bookTitle = computed(() => renderProject.value?.name?.trim() || 'Novo projeto');

/** Um projeto que já existe abre no índice; ao criar, as etapas seguem em sequência, pela fita. */
// começa (e volta a ficar, ao fechar) ligado: assim nenhuma folha nasce antes de se saber por onde o livro abriu
const showIndex = ref(true);
const hasIndex = computed(() => isPhone.value && !!getProjectId(props.project));
const atIndex = computed(() => hasIndex.value && showIndex.value);
const headTitle = computed(() =>
  hasIndex.value && !atIndex.value ? GRIMOIRE_CHAPTERS[currentIndex.value]!.title : bookTitle.value,
);
/** Lendo (ou editando) uma etapa de um projeto que já existe, no celular: a moldura da sala */
const pageView = computed(() => {
  if (!hasIndex.value || atIndex.value) return null;
  if (editing.value) return { tome: null };
  const item = toListItem(renderProject.value as Project);
  const initial = item.name.trim().charAt(0).toUpperCase();
  return { tome: { color: item.color, initial, seal: deadlineSeal(item) } };
});
const headSub = computed(() => {
  if (!hasIndex.value) return undefined;
  return atIndex.value ? 'Índice do tomo' : bookTitle.value;
});
/** A chave só aparece lendo: editando, as duas folhas vêm uma embaixo da outra. */
const halves = computed(() => {
  if (!hasIndex.value || atIndex.value || editing.value) return null;
  const { id } = GRIMOIRE_CHAPTERS[currentIndex.value]!;
  // sem objetivo não há critérios: a folha é só o convite para planejar
  if (id === 'smart' && !renderProject.value?.smartObjective) return null;
  return BOOK_HALVES[id] ?? null;
});
async function openChapter(id: string) {
  showIndex.value = false;
  // as folhas estavam escondidas: só depois de aparecer elas têm largura para rolar até a etapa
  await nextTick();
  goToChapter(id);
}

// antes do watch das folhas: aberto no índice, nenhuma pode nascer
watch(
  () => props.isOpen,
  (open) => {
    showIndex.value = !open || (!props.startInEdit && props.focusedSlide <= 0);
  },
  { immediate: true },
);

/** No celular cada folha só nasce quando a vizinha aparece: as onze juntas pediriam tudo ao servidor de uma vez. */
const opened = ref(new Set<number>());
watch([currentIndex, () => props.isOpen, atIndex], ([index, open, onIndex]) => {
  if (!open) opened.value.clear();
  else if (!onIndex) for (const near of [index - 1, index, index + 1]) opened.value.add(near);
});
const isOpened = (index: number) => !isPhone.value || opened.value.has(index);

/** A árvore de entregas guarda as mudanças nela mesma: com ela aberta, pergunta sempre. */
const mayHaveChanges = () =>
  opened.value.has(2) || JSON.stringify(draft.value) !== JSON.stringify(props.project);

const askLeave = async () =>
  !mayHaveChanges() ||
  askConfirm({
    title: 'Sair sem salvar?',
    message: 'O que você mudou neste projeto não foi salvo.',
    confirmText: 'Sair sem salvar',
    cancelText: 'Continuar editando',
    danger: true,
  });

/** Voltar: de uma etapa para o índice; do índice (ou criando) fecha o livro. */
async function leaveBook() {
  if (editing.value && !(await askLeave())) return;
  if (!hasIndex.value || atIndex.value) return closeModal();
  if (editing.value) {
    cancelEdit();
    opened.value.clear();
  }
  showIndex.value = true;
}

/** Ao criar não há livro para voltar a ler: cancelar fecha. */
async function leaveEdit() {
  if (!(await askLeave())) return;
  if (getProjectId(props.project)) cancelEdit();
  else closeModal();
}

// Save/Delete
const saveEdit = async () => {
  if (!draft.value || !isValid.value) return;
  try {
    saving.value = true;
    // edições que só vivem na tela (a WBS) são gravadas antes; se falhar, o livro segue em edição
    if (!(await saveAllPages())) return;
    const id = getProjectId(props.project);
    const { data, error } = id ? await api.update(id, draft.value) : await api.create(draft.value);
    // com erro, o livro segue em edição: fechar perderia o que foi escrito
    if (error) {
      notify(`Não foi possível salvar o projeto: ${apiErrorMessage(error)}`, 'error');
      return;
    }
    emit('updated', data);
    cancelEdit();
  } finally {
    saving.value = false;
  }
};

const showDeleteDialog = ref(false);
const taskCount = ref(0);

// Reload project (for SMART objective updates)
async function reloadProject() {
  if (!props.project?._id) return;

  try {
    const id = props.project._id;
    const { get } = useApi(`/projects/${id}`);
    const { data, error } = await get();
    if (error) {
      throw error;
    }
    emit('refreshed', data);
  } catch (error) {
    console.error('Failed to reload project:', error);
  }
}

// Load task count when project changes
watch(
  () => props.project,
  async (newProject) => {
    if (newProject?._id) {
      const { data } = await useApi(`/projects/${newProject._id}/tasks`).get();
      taskCount.value = Array.isArray(data) ? data.length : 0;
    } else {
      taskCount.value = 0;
    }
  },
  { immediate: true },
);

const confirmDelete = async (deleteTasks: boolean) => {
  if (!props.project) return;
  const id = getProjectId(props.project);
  showDeleteDialog.value = false;

  const { error } = await useApi(`/projects/${id}?deleteTasks=${deleteTasks}`).remove();
  if (error) {
    console.error('Error deleting project:', error);
    notify('Não foi possível excluir o projeto. Tente novamente.', 'error');
    return;
  }

  emit('deleted', props.project);
  closeModal();
};

// Backdrop/Close
const onBackdrop = () => {
  if (editing.value) return;
  closeModal();
};
const closeModal = () => {
  if (isClosing.value || !props.isOpen) return;
  if (isPhone.value) return finishClose();
  isClosing.value = true;
  if (closeTimeout) window.clearTimeout(closeTimeout);
  closeTimeout = window.setTimeout(finishClose, CLOSE_ANIM_MS + 50);
};
function finishClose() {
  if (closeTimeout) {
    window.clearTimeout(closeTimeout);
    closeTimeout = null;
  }
  isClosing.value = false;
  resetEditing();
  emit('close');
}

onMounted(() => {
  attach();
});

onBeforeUnmount(() => {
  detach();
});

// Open/close effects
watch(
  () => props.isOpen,
  async (open) => {
    if (open) {
      await nextTick();
      reset();
      if (!isPhone.value) createSparkles();
      attach();
      // Navigate to focused slide if not 0
      if (props.focusedSlide > 0) {
        if (props.instant) {
          // Já veio de um livro aberto: vai direto à etapa, sem rolar pelas anteriores
          jumpTo(props.focusedSlide);
        } else {
          setTimeout(() => {
            go(props.focusedSlide);
          }, 50);
        }
      }
      if (props.startInEdit) {
        // Start editing for create flow or quick edit
        startEdit();
      }
    } else if (!isClosing.value) {
      clearSparkles();
      detach();
    }
  },
);
</script>

<style scoped>
.toolbar {
  display: none;
}
.icon-floating-close {
  position: absolute;
  top: 0.5rem;
  right: 0.5rem;
  background: rgba(0, 0, 0, 0.45);
  border: none;
  color: #fff;
  border-radius: 50%;
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  backdrop-filter: blur(4px);
}
.icon-floating-close:hover {
  background: rgba(0, 0, 0, 0.65);
}
.creation-lock-hint {
  margin: 0.75rem 0 0;
  padding: 0.4rem 0.9rem;
  border-radius: 6px;
  background: rgba(20, 12, 6, 0.85);
  border: 1px solid #d4af37;
  color: #fef08a;
  font-family: 'Irish Grover', cursive;
  font-size: 0.95rem;
  text-align: center;
}

.actions-bar {
  margin-top: 1.25rem;
  display: flex;
  gap: 0.75rem;
  justify-content: center;
  flex-wrap: wrap; /* fix click */
  position: relative;
  z-index: 3001;
  pointer-events: auto;
}
.action-btn {
  background: rgba(255, 255, 255, 0.09);
  color: #fff;
  border: 1px solid rgba(255, 255, 255, 0.18);
  padding: 0.55rem 1.1rem;
  border-radius: 6px;
  cursor: pointer;
  font: inherit;
  font-size: 0.9rem;
  letter-spacing: 0.5px;
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  transition: 0.25s;
}
.action-btn:hover {
  background: rgba(255, 255, 255, 0.18);
}
.action-btn.primary {
  background: #2563eb;
  border-color: #1d4ed8;
}
.action-btn.primary:hover {
  background: #1d4ed8;
}
.action-btn.danger {
  background: #dc2626;
  border-color: #b91c1c;
}
.action-btn.danger:hover {
  background: #b91c1c;
}
.action-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
</style>

<style src="./BookModal.css"></style>
<style src="./styles/book-phone-pages.css"></style>
<style src="./styles/book-phone-frame.css"></style>
<style src="./styles/book-phone-heavy.css"></style>
