<template>
  <!-- vale na hora: não espera o "Salvar" -->
  <div ref="root" class="areas">
    <h3>Áreas da vida</h3>
    <p>
      Uma lista curta para juntar projetos, hábitos e notas, no filtro do mural, na Biblioteca e no
      resumo do mês. Escolher uma área é opcional.
    </p>

    <ul v-if="areas.length" class="list" aria-label="Áreas da vida">
      <li v-for="area in areas" :key="area.id">
        <form v-if="editing === area.id" class="row" @submit.prevent="saveName(area.id)">
          <input
            v-model="newName"
            type="text"
            :maxlength="MAX_AREA_NAME"
            :aria-label="`Novo nome da área ${area.name}`"
            data-rename
            @keydown.esc.stop.prevent="editing = null"
          />
          <button type="submit" :disabled="busy || !newName.trim()">Guardar</button>
          <button type="button" @click="editing = null">Cancelar</button>
        </form>
        <div v-else class="row">
          <details>
            <summary>
              {{ area.name }} <small>{{ contentsText(contents.get(area.id)!) }}</small>
            </summary>
            <ul class="inside">
              <li v-for="project in contents.get(area.id)!.projects" :key="project.id">
                <span aria-hidden="true">📚</span> {{ project.name }}
              </li>
              <li v-for="habit in contents.get(area.id)!.habits" :key="habit.id">
                <span aria-hidden="true">🔁</span> {{ habit.name }}
              </li>
              <li v-for="note in contents.get(area.id)!.notes" :key="note.id">
                <span aria-hidden="true">🗒️</span> {{ note.name }}
              </li>
              <li v-if="contentsText(contents.get(area.id)!) === 'vazia'">
                Escolha esta área nos dados de um projeto, na ficha de um hábito ou numa nota.
              </li>
            </ul>
          </details>
          <button type="button" :aria-label="`Renomear ${area.name}`" @click="startRename(area)">
            Renomear
          </button>
          <button
            type="button"
            :aria-label="`Apagar ${area.name}`"
            :disabled="busy"
            @click="remove(area)"
          >
            Apagar
          </button>
        </div>
      </li>
    </ul>

    <form v-if="areas.length < MAX_AREAS" class="row" @submit.prevent="create">
      <input
        v-model="created"
        type="text"
        :maxlength="MAX_AREA_NAME"
        placeholder="Nova área"
        aria-label="Nome da nova área"
      />
      <button type="submit" :disabled="busy || !created.trim()">Criar área</button>
    </form>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { useLifeAreas } from '~/composables/useLifeAreas';
import { useNotes } from '~/composables/useNotes';
import { useSettingsDialog } from '~/composables/ui/useSettingsDialog';
import {
  MAX_AREAS,
  MAX_AREA_NAME,
  contentsByArea,
  contentsText,
  type LifeArea,
} from '~/composables/utils/lifeAreas';
import { useProjectStore } from '~/stores/project';
import { useTaskStore } from '~/stores/task';

const props = defineProps<{ active: boolean }>();
const { areas, busy, ensure, add, rename, remove } = useLifeAreas();
const { requestedPart } = useSettingsDialog();
const { notes, ensure: ensureNotes } = useNotes();
const projectStore = useProjectStore();
const taskStore = useTaskStore();

const root = ref<HTMLElement | null>(null);
const created = ref('');
const editing = ref<string | null>(null);
const newName = ref('');
const error = ref('');

const contents = computed(() =>
  contentsByArea(areas.value, projectStore.projects as any[], taskStore.tasks as any[], notes.value),
);

async function create() {
  error.value = (await add(created.value.trim())) ?? '';
  if (!error.value) created.value = '';
}

async function startRename(area: LifeArea) {
  editing.value = area.id;
  newName.value = area.name;
  error.value = '';
  await nextTick();
  root.value?.querySelector<HTMLInputElement>('[data-rename]')?.focus();
}
async function saveName(id: string) {
  error.value = (await rename(id, newName.value.trim())) ?? '';
  if (!error.value) editing.value = null;
}

watch(
  () => props.active,
  async (active) => {
    error.value = '';
    editing.value = null;
    if (!active) return;
    await Promise.all([ensure(), ensureNotes(), projectStore.loadProjects(), taskStore.loadTasks()]);
    if (requestedPart.value !== 'areas') return;
    requestedPart.value = '';
    await nextTick();
    root.value?.scrollIntoView?.({ block: 'start' });
  },
  { immediate: true },
);
</script>

<style scoped>
.areas {
  display: grid;
  gap: 0.6rem;
  margin-top: 1.5rem;
}

h3 {
  margin: 0;
  font-size: 1.05rem;
}

p {
  margin: 0;
  color: var(--ink-soft);
  font-size: 0.85rem;
}

.list,
.inside {
  margin: 0;
  padding: 0;
  list-style: none;
}

.list > li {
  padding: 0.4rem 0;
  border-top: 1px solid rgba(212, 165, 55, 0.2);
}

.row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 0.4rem;
}

details {
  flex: 1 1 12rem;
  min-width: 0;
}

summary {
  min-height: 32px;
  font-size: 0.95rem;
  line-height: 32px;
  overflow-wrap: anywhere;
  cursor: pointer;
}

small {
  margin-left: 0.4rem;
  color: var(--ink-soft);
}

.inside {
  padding: 0.2rem 0 0.3rem 1.1rem;
  color: var(--ink-soft);
  font-size: 0.88rem;
}

.inside li {
  padding: 0.15rem 0;
  overflow-wrap: anywhere;
}

input {
  flex: 1 1 10rem;
  max-width: 20rem;
  min-width: 0;
  min-height: 32px;
  padding: 0.3rem 0.6rem;
  border: 1px solid rgba(212, 165, 55, 0.35);
  border-radius: 6px;
  background: hsl(24, 30%, 12%);
  color: var(--ink);
  font: inherit;
}

button {
  min-height: 32px;
  padding: 4px 10px;
  background: rgba(255, 252, 242, 0.85);
  border: 1.5px solid #6a4520;
  border-radius: 7px;
  color: #35190a;
  font-size: 0.8rem;
  font-weight: 700;
  cursor: pointer;
}

button:disabled {
  opacity: 0.55;
  cursor: default;
}

.error {
  color: #ffb4a8;
  font-weight: 700;
}

@media (max-width: 600px) {
  button,
  input,
  summary {
    min-height: 44px;
  }

  input {
    font-size: 16px;
  }

  /* os dois botões descem juntos */
  details {
    flex-basis: 100%;
  }

  summary {
    line-height: 44px;
  }
}
</style>
