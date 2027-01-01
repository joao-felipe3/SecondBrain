<!--
  A Entrada da Descarga: os pensamentos à espera de um destino. Mora na caixa que abre de qualquer sala e na Revisão da
  semana (`paper`, com as cores do pergaminho).
-->
<template>
  <div :class="{ 'bd-paper': paper }">
    <p v-if="loading && !items.length && !waiting.length" class="bd-empty">Carregando capturas…</p>
    <p v-else-if="!items.length && !waiting.length" class="bd-empty">
      Mente livre: nenhuma pendência solta.
    </p>

    <ul v-else class="bd-list">
      <li v-for="thought in waiting" :key="thought.id" class="bd-item">
        <ThoughtText class="bd-text" :text="thought.text" />
        <small class="bd-waiting">Guardado neste aparelho, à espera da conexão</small>
      </li>
      <li v-for="item in items" :key="item._id" class="bd-item">
        <ThoughtText class="bd-text" :text="item.text" />
        <form
          v-if="turning === item._id"
          class="bd-task"
          aria-label="Nova tarefa"
          @submit.prevent="createTask(item._id)"
          @keydown.esc.stop="turning = null"
        >
          <div class="bd-field">
            <label :for="dayId">Prazo</label>
            <input :id="dayId" v-model="day" type="date" class="bd-input" :min="todayKey()" />
            <button v-if="day" type="button" class="bd-undated" @click="day = ''">
              Deixar sem prazo
            </button>
            <small v-else class="bd-waiting">Sem prazo</small>
          </div>
          <label class="bd-field">
            <span>Projeto</span>
            <select v-model="projectId" class="bd-input">
              <option value="">Cotidiano</option>
              <option v-for="project in openProjects" :key="project.id" :value="project.id">
                {{ project.name }}
              </option>
            </select>
          </label>
          <div class="bd-actions">
            <button ref="createButton" type="submit" class="bd-btn" :disabled="creating">
              {{ creating ? 'Criando…' : 'Criar tarefa' }}
            </button>
            <button type="button" class="bd-btn bd-btn--plain" @click="turning = null">Cancelar</button>
          </div>
        </form>
        <div v-else class="bd-actions">
          <button type="button" class="bd-btn" @click="turnIntoTask(item._id)">Virar Tarefa</button>
          <button type="button" class="bd-btn" @click="convert(item._id, 'note')">Nota</button>
          <button
            type="button"
            class="bd-btn"
            title="Guardar em “Um dia”, sem aviso"
            @click="convert(item._id, 'parking-lot')"
          >
            Um dia
          </button>
          <button
            type="button"
            class="bd-btn bd-btn--del"
            aria-label="Apagar pensamento"
            @click="discard(item._id)"
          >
            ✕
          </button>
        </div>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useId } from 'vue';
import { useBrainDump } from '~/composables/useBrainDump';
import { addDays, dayToDeadline, todayKey } from '~/composables/utils/dayKeys';
import ThoughtText from '~/features/cognitive/components/ThoughtText.vue';
import { useProjectStore } from '~/stores/project';

defineProps<{ paper?: boolean }>();

const { loading, items, waiting, convert, discard } = useBrainDump();

// ---- "Virar Tarefa": prazo e projeto já vêm preenchidos (amanhã, Cotidiano); basta confirmar

const projectStore = useProjectStore();
/** O pensamento com o formulário aberto. */
const turning = ref<string | null>(null);
const day = ref('');
const dayId = useId();
const projectId = ref('');
const creating = ref(false);
const createButton = ref<HTMLButtonElement[]>([]);
const openProjects = computed(() =>
  projectStore.goalProjects
    .filter((project) => project.status !== 'completed' && project.status !== 'archived')
    .map((project) => ({ id: String(project._id ?? project.id ?? ''), name: project.name }))
    .sort((a, b) => a.name.localeCompare(b.name)),
);

async function turnIntoTask(id: string) {
  turning.value = id;
  day.value = addDays(todayKey(), 1);
  projectId.value = '';
  void projectStore.loadProjects();
  await nextTick();
  createButton.value[0]?.focus();
}

async function createTask(id: string) {
  if (creating.value) return;
  creating.value = true;
  const done = await convert(id, 'task', {
    deadline: day.value ? dayToDeadline(day.value) : null,
    ...(projectId.value ? { projectId: projectId.value } : {}),
  });
  creating.value = false;
  if (done) turning.value = null;
}
</script>

<style scoped src="./BrainDumpDrawer.css"></style>
<style scoped>
/* na Revisão da semana: tinta escura sobre o pergaminho */
.bd-paper .bd-empty,
.bd-paper .bd-field,
.bd-paper .bd-undated,
.bd-paper .bd-btn--plain,
.bd-paper .bd-waiting {
  color: var(--ink-soft);
  opacity: 1;
}

.bd-paper .bd-empty {
  font-size: 1.3rem;
  font-style: italic;
}

.bd-paper .bd-item {
  padding: 0.6rem 0.75rem;
  border: 2px solid rgba(36, 16, 2, 0.4);
  border-radius: 7px 11px 8px 10px;
  background: rgba(255, 247, 222, 0.62);
}

.bd-paper .bd-text {
  color: var(--ink);
  font-size: 1.3rem;
  line-height: 1.2;
}

.bd-paper .bd-btn {
  min-height: 34px;
  padding: 0.2rem 0.7rem;
  border-color: rgba(36, 16, 2, 0.55);
  font-size: 1rem;
}

.bd-paper .bd-btn--del {
  color: #8e1408;
  background: transparent;
}

.bd-paper .bd-field {
  font-size: 1rem;
}

.bd-paper .bd-input {
  border-color: rgba(36, 16, 2, 0.55);
  background: #fff7de;
  color: var(--ink);
  font-size: 1rem;
  color-scheme: light;
}

.bd-paper option {
  background: #fff7de;
  color: var(--ink);
}

html.is-phone .bd-paper .bd-text {
  font-size: 1rem;
}

html.is-phone .bd-paper .bd-btn {
  min-width: 44px;
  min-height: 44px;
  padding: 0.2rem 0.55rem;
  font-size: 0.9rem;
}
</style>
