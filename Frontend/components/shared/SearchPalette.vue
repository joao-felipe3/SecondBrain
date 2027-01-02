<template>
  <!-- Busca em tarefas, projetos, notas, estudos, compromissos e vencimentos: `/` ou Ctrl+K abrem de qualquer sala -->
  <v-dialog :model-value="isOpen" max-width="580" @update:model-value="onToggle">
    <v-card v-if="isOpen" class="search-card" role="dialog" aria-label="Buscar no app">
      <div class="search-head">
        <span class="search-glass" aria-hidden="true">🔍</span>
        <input
          ref="inputRef"
          v-model="query"
          class="search-input"
          type="text"
          role="combobox"
          autocomplete="off"
          spellcheck="false"
          placeholder="Buscar no app…"
          aria-label="Buscar"
          aria-controls="search-results"
          :aria-expanded="hits.length > 0"
          :aria-activedescendant="hits.length ? `search-hit-${active}` : undefined"
          @keydown="onKeydown"
        />
      </div>

      <ul v-if="hits.length" id="search-results" class="search-results" role="listbox">
        <li
          v-for="(hit, index) in hits"
          :id="`search-hit-${index}`"
          :key="`${hit.kind}:${hit.id}`"
          class="search-hit"
          :class="{ 'is-active': index === active }"
          role="option"
          :aria-selected="index === active"
          @mousemove="active = index"
          @click="pick(hit)"
        >
          <span class="hit-icon" aria-hidden="true">{{ KIND_ICON[hit.kind] }}</span>
          <span class="hit-text">
            <span class="hit-title">{{ hit.title }}</span>
            <span class="hit-sub">{{ hit.subtitle }}</span>
          </span>
        </li>
      </ul>
      <p v-else-if="trimmed" class="search-note">Nada encontrado para “{{ trimmed }}”.</p>
      <p v-else class="search-note">Digite para buscar. ↑ ↓ escolhem, Enter abre, Esc fecha.</p>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useTaskStore } from '~/stores/task';
import { useProjectStore } from '~/stores/project';
import {
  KIND_ICON,
  SEARCH_LIMIT,
  searchEntities,
  type CommitmentEntry,
  type SearchHit,
} from '~/composables/utils/search';
import { todayKey } from '~/composables/utils/dayKeys';
import { apiRequest } from '~/composables/api/http';
import { openDueItems, useDueItems } from '~/composables/useDueItems';
import { useStudyOutline } from '~/composables/useStudyOutline';
import { openNote, useNotes } from '~/composables/useNotes';
import { closeSearch, handleSearchShortcut, useSearchPalette } from '~/composables/ui/useSearchPalette';

const router = useRouter();
const { notes, ensure: ensureNotes } = useNotes();
const taskStore = useTaskStore();
const projectStore = useProjectStore();
const { isOpen, query } = useSearchPalette();
const { items: dueItems, ensure: ensureDueItems } = useDueItems();
const study = useStudyOutline();
const commitments = shallowRef<CommitmentEntry[]>([]);
const today = ref(todayKey());

const inputRef = ref<HTMLInputElement | null>(null);
const active = ref(0);

const trimmed = computed(() => query.value.trim());
const hits = computed(() =>
  searchEntities(
    query.value,
    taskStore.tasks,
    projectStore.projects,
    SEARCH_LIMIT,
    notes.value,
    study.tracks.value,
    { commitments: commitments.value, dueItems: dueItems.value, today: today.value },
  ),
);

/** Não há quem os guarde fora do calendário: cada abertura pede de novo. Sem resposta, ficam os de antes. */
async function loadCommitments() {
  const data = await apiRequest<unknown>(`/commitments/index?today=${today.value}`).catch(() => null);
  if (Array.isArray(data)) commitments.value = data as CommitmentEntry[];
}

watch(query, () => {
  active.value = 0;
});

// Ao abrir: garante os dados (o store reaproveita o que já tem) e põe o cursor no campo
watch(isOpen, async (open) => {
  if (!open) return;
  active.value = 0;
  void taskStore.loadTasks();
  void projectStore.loadProjects();
  void ensureNotes();
  void ensureDueItems();
  void study.refresh();
  today.value = todayKey();
  void loadCommitments();
  await nextTick();
  inputRef.value?.focus();
});

const onToggle = (open: boolean) => {
  if (!open) closeSearch();
};

function pick(hit: SearchHit) {
  closeSearch();
  if (hit.kind === 'note') void openNote(hit.id);
  else if (hit.kind === 'due') openDueItems(hit.id);
  // `force`: o mesmo dia ou módulo pode ser pedido de novo
  else if (hit.kind === 'commitment')
    void router.push({ path: '/calendar', query: { dia: hit.day }, force: true });
  else if (hit.kind === 'track')
    void router.push({ path: '/academy', query: { trilha: hit.id }, force: true });
  else if (hit.kind === 'module') {
    const trilha = study.trackOfModule(hit.id)?.id ?? '';
    void router.push({ path: '/academy', query: { trilha, roteiro: hit.id }, force: true });
  } else if (hit.kind === 'task') void router.push({ path: '/tasks', query: { taskId: hit.id } });
  else void router.push({ path: '/projects', query: { projectId: hit.id } });
}

function onKeydown(event: KeyboardEvent) {
  const count = hits.value.length;
  if (event.key === 'ArrowDown' && count) {
    event.preventDefault();
    active.value = (active.value + 1) % count;
  } else if (event.key === 'ArrowUp' && count) {
    event.preventDefault();
    active.value = (active.value - 1 + count) % count;
  } else if (event.key === 'Enter' && count && !event.isComposing) {
    event.preventDefault();
    pick(hits.value[active.value]!);
  }
}

onMounted(() => window.addEventListener('keydown', handleSearchShortcut));
onBeforeUnmount(() => window.removeEventListener('keydown', handleSearchShortcut));
</script>

<style scoped>
.search-card {
  background: hsl(38, 45%, 92%);
  color: #3d2814;
  overflow: hidden;
}

.search-head {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.75rem 1rem;
  border-bottom: 2px solid hsl(30, 40%, 70%);
}

.search-input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: inherit;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.05rem;
}

.search-input::placeholder {
  color: hsl(30, 25%, 45%);
}

.search-results {
  list-style: none;
  margin: 0;
  padding: 0.35rem;
  max-height: min(60vh, 420px);
  overflow-y: auto;
}

.search-hit {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  padding: 0.5rem 0.65rem;
  border-radius: 8px;
  cursor: pointer;
}

.search-hit.is-active {
  background: hsl(38, 60%, 82%);
  box-shadow: inset 0 0 0 1.5px hsl(30, 45%, 40%);
}

.hit-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.hit-title {
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.hit-sub {
  font-size: 0.78rem;
  color: hsl(30, 30%, 38%);
}

.search-note {
  margin: 0;
  padding: 1rem 1.2rem;
  font-size: 0.9rem;
  color: hsl(30, 30%, 38%);
}
</style>
