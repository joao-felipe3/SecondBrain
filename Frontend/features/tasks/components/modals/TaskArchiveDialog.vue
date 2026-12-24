<template>
  <!-- Arquivadas e lixeira: abre pelos filtros do mural e pela Estante da Revisão da Semana -->
  <v-dialog
    :model-value="isOpen"
    max-width="760"
    content-class="task-archive-dialog-content"
    scrim="rgba(8, 4, 2, 0.6)"
    @update:model-value="isOpen = $event"
  >
    <div v-if="isOpen" class="ta-scroll">
      <ScrollPanel
        title="Arquivadas e lixeira"
        subtitle="O que saiu do mural e ainda pode voltar"
        @close="isOpen = false"
      >
        <p v-if="failed" class="ta-empty" role="alert">
          Não foi possível abrir a lista agora.
          <button type="button" class="ta-link" @click="load">Tentar de novo</button>
        </p>
        <p v-else-if="loading && !archived.length && !trashed.length" class="ta-empty">Procurando…</p>
        <template v-else>
          <section v-for="section in sections" :key="section.title" class="ta-section">
            <h3>{{ section.title }}</h3>
            <p v-if="section.hint" class="ta-hint">{{ section.hint }}</p>
            <p v-if="!section.items.length" class="ta-empty">{{ section.empty }}</p>
            <ul v-else class="ta-list">
              <li v-for="item in section.items" :key="item.id" class="ta-item">
                <span class="ta-name">
                  {{ item.name }}
                  <small v-if="item.project">{{ item.project }}</small>
                </span>
                <span v-if="item.when" class="ta-chip">{{ item.when }}</span>
                <button
                  type="button"
                  class="ta-btn"
                  :aria-label="`Restaurar “${item.name}”`"
                  :disabled="busy !== null"
                  @click="bringBack(item.id, item.name, item.projectId)"
                >
                  {{ busy === item.id ? 'Trazendo…' : 'Restaurar' }}
                </button>
              </li>
            </ul>
          </section>
        </template>
      </ScrollPanel>
    </div>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import ScrollPanel from '~/components/ui/panels/ScrollPanel.vue';
import { notify } from '~/composables/ui/useNotice';
import { useTaskArchive } from '~/composables/useTaskArchive';
import { archivedProjectIds } from '~/features/tasks/composables/kanbanRules';
import { useProjectStore } from '~/stores/project';
import { useTaskStore } from '~/stores/task';

const { isOpen, archived, trashed, loading, failed, load, restore } = useTaskArchive();
const taskStore = useTaskStore();
const projectStore = useProjectStore();
const busy = ref<string | null>(null);

const projectNames = computed(
  () => new Map((projectStore.projects as any[]).map((p) => [String(p._id), String(p.name ?? '')])),
);
const projectOf = (id: string | null) => (id ? projectNames.value.get(id) : undefined);
const dayLabel = (day: string) => day.split('-').reverse().join('/');

const sections = computed(() => [
  {
    title: 'Arquivadas',
    hint: '',
    empty: 'Nenhuma tarefa arquivada.',
    items: archived.value.map((item) => ({
      ...item,
      project: projectOf(item.projectId),
      when: item.since ? `desde ${dayLabel(item.since)}` : '',
    })),
  },
  {
    title: 'Lixeira',
    hint: 'O que você apaga fica aqui por 30 dias e depois some de vez.',
    empty: 'A lixeira está vazia.',
    items: trashed.value.map((item) => ({
      ...item,
      project: projectOf(item.projectId),
      when: item.daysLeft === 1 ? 'some em 1 dia' : `some em ${item.daysLeft} dias`,
    })),
  },
]);

watch(
  isOpen,
  (open) => {
    if (!open) return;
    void load();
    void projectStore.loadProjects();
  },
  { immediate: true },
);

async function bringBack(id: string, name: string, projectId: string | null) {
  busy.value = id;
  const problem = await restore(id);
  busy.value = null;
  if (problem) {
    notify(problem, 'error');
    // pode ter vencido, ou voltado por outro aparelho
    void load();
    return;
  }
  void taskStore.loadTasks(true);
  const closed = projectId && archivedProjectIds(projectStore.projects as any[]).has(projectId);
  notify(
    closed
      ? `“${name}” voltou, mas o projeto dela está arquivado: ela aparece quando ele for reaberto.`
      : `“${name}” voltou.`,
    closed ? 'info' : 'success',
  );
}
</script>

<style>
/* o diálogo é teleportado: o tamanho da folha vem de uma regra sem escopo */
.task-archive-dialog-content {
  height: min(86vh, 760px);
  overflow: visible !important;
  box-shadow: none !important;
  background: transparent !important;
}
</style>

<style scoped>
.ta-scroll {
  height: 100%;
  --ink: #241002;
  --ink-soft: #3f220a;
  font-family: 'IM Fell English', Georgia, serif;
  color: var(--ink);
}

.ta-section + .ta-section {
  margin-top: 1.4rem;
}

.ta-section h3 {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  margin: 0 0 0.5rem;
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.6rem;
  font-weight: 400;
  color: var(--ink-soft);
}

.ta-section h3::after {
  content: '';
  flex: 1;
  height: 2px;
  background: linear-gradient(90deg, var(--ink-soft), transparent);
}

.ta-hint,
.ta-empty {
  margin: 0 0 0.5rem;
  font-size: 1.2rem;
  font-style: italic;
  color: var(--ink-soft);
}

.ta-list {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.ta-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem 0.6rem;
  padding: 0.6rem 0.75rem;
  border: 2px solid rgba(36, 16, 2, 0.4);
  border-radius: 7px 11px 8px 10px;
  background: rgba(255, 247, 222, 0.62);
}

.ta-name {
  flex: 1 1 12rem;
  min-width: 0;
  overflow-wrap: anywhere;
  font-size: 1.3rem;
  line-height: 1.2;
}

.ta-name small {
  display: block;
  font-size: 1rem;
  color: var(--ink-soft);
}

.ta-chip {
  padding: 0.05rem 0.6rem;
  border: 1.5px solid rgba(36, 16, 2, 0.45);
  border-radius: 999px;
  background: rgba(214, 178, 110, 0.4);
  font-size: 1rem;
  color: var(--ink-soft);
}

/* a mesma faixa vermelha da Revisão da Semana */
.ta-btn {
  padding: 0.3rem 1.2rem;
  border: 0;
  background:
    linear-gradient(180deg, rgba(255, 225, 190, 0.18), transparent 45%),
    linear-gradient(180deg, #8f2a1b, #5a130b);
  clip-path: polygon(0 0, 100% 0, 94% 50%, 100% 100%, 0 100%, 6% 50%);
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.2rem;
  color: #f8e3b4;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
  cursor: pointer;
}

.ta-btn:hover:not(:disabled) {
  filter: brightness(1.15);
}

.ta-btn:disabled {
  opacity: 0.6;
  cursor: default;
}

/* o recorte da faixa esconderia o contorno do foco */
.ta-btn:focus-visible {
  text-decoration: underline;
  text-underline-offset: 4px;
  filter: brightness(1.25);
}

.ta-link {
  border: 0;
  background: none;
  font: inherit;
  color: inherit;
  text-decoration: underline;
  text-underline-offset: 4px;
  cursor: pointer;
}

@media (max-width: 600px) {
  .ta-btn,
  .ta-link {
    min-height: 44px;
  }
}
</style>
