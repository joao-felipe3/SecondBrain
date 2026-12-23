<template>
  <div
    :class="['materials-panel', { 'is-dragging': dragging }]"
    data-testid="materials-panel"
    @dragover.prevent="dragging = true"
    @dragleave.prevent="dragging = false"
    @drop.prevent="onDrop"
  >
    <div class="smart-label">📚 Materiais de apoio (opcional)</div>
    <p class="text-caption text-medium-emphasis mb-2">
      Envie PDFs de aula e provas antigas ou aprove fontes da web no agente. O SecondBrain indexa o texto
      para apoiar a WBS e as conversas do projeto; arquivos enviados não ficam guardados, só o texto.
    </p>

    <div class="d-flex align-center flex-wrap gap-2 mb-2">
      <v-btn-toggle v-model="kind" mandatory density="compact" variant="outlined" color="primary">
        <v-btn value="aula" size="small">Aula</v-btn>
        <v-btn value="prova" size="small">Prova antiga</v-btn>
        <v-btn value="outro" size="small">Outro</v-btn>
      </v-btn-toggle>
      <v-btn size="small" variant="tonal" :loading="uploading" @click="picker?.click()">
        Enviar arquivos
      </v-btn>
      <span class="drop-hint text-caption text-medium-emphasis">ou arraste os arquivos para cá</span>
      <input
        ref="picker"
        type="file"
        multiple
        accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
        class="d-none"
        data-testid="materials-input"
        @change="onPick"
      />
    </div>

    <v-alert v-if="error" type="warning" variant="tonal" density="compact" class="mb-2">{{
      error
    }}</v-alert>

    <ul v-if="materials.length" class="materials-list">
      <li v-for="m in visibleMaterials" :key="m._id" class="material-card" :data-status="m.status">
        <details class="material-disclosure">
          <summary class="material-summary">
            <span :class="['material-kind', { 'material-kind--web': m.origin === 'web' }]">
              {{ m.origin === 'web' ? 'web' : m.kind }}
            </span>
            <span class="material-name">{{ m.name }}</span>
            <span v-if="m.status === 'indexado'" class="material-stats">
              {{ m.pages }} pág. · {{ m.chunks }} trechos
            </span>
            <span v-else class="material-error">Falha ao indexar</span>
            <span class="material-expand" aria-hidden="true">⌄</span>
          </summary>
          <div class="material-details">
            <a
              v-if="m.origin === 'web' && webLinks([{ title: m.name, url: m.sourceUrl ?? '' }]).length"
              class="material-source-link"
              :href="m.sourceUrl"
              target="_blank"
              rel="noopener noreferrer"
            >
              Abrir fonte original ↗
            </a>
            <p v-if="m.status === 'erro' && m.error" class="material-error-detail">{{ m.error }}</p>
            <p
              v-if="m.kind === 'prova' && m.status === 'indexado'"
              class="material-topics"
              data-testid="material-topics"
            >
              <template v-if="m.topics?.length">
                Tópicos cobrados:
                {{
                  m.topics
                    .map((t) => ((t.count ?? 1) > 1 ? `${t.name} (${t.count}x)` : t.name))
                    .join(', ')
                }}
              </template>
              <template v-else
                >Tópicos ainda não extraídos: saem quando as perguntas são geradas.</template
              >
            </p>
          </div>
        </details>
        <v-btn
          icon="mdi-close"
          size="x-small"
          variant="text"
          :aria-label="`Remover ${m.name}`"
          @click="remove(m._id)"
        />
      </li>
    </ul>
    <button
      v-if="materials.length > INITIAL_VISIBLE_MATERIALS"
      class="materials-toggle"
      type="button"
      data-testid="materials-toggle"
      :aria-expanded="showAllMaterials"
      @click="showAllMaterials = !showAllMaterials"
    >
      {{
        showAllMaterials
          ? 'Mostrar menos fontes'
          : `Mostrar mais ${materials.length - INITIAL_VISIBLE_MATERIALS} fontes`
      }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { webLinks } from '~/features/projects/composables/usePlanResearch';
import {
  useProjectMaterials,
  type MaterialKind,
} from '~/features/projects/composables/useProjectMaterials';

const props = defineProps<{ projectId: string }>();

const { materials, uploading, error, load, upload, remove } = useProjectMaterials(() => props.projectId);
const kind = ref<MaterialKind>('aula');
const picker = ref<HTMLInputElement | null>(null);
const dragging = ref(false);
const showAllMaterials = ref(false);
const INITIAL_VISIBLE_MATERIALS = 6;
const visibleMaterials = computed(() =>
  showAllMaterials.value ? materials.value : materials.value.slice(0, INITIAL_VISIBLE_MATERIALS),
);

onMounted(load);

async function onDrop(event: DragEvent) {
  dragging.value = false;
  const files = Array.from(event.dataTransfer?.files ?? []);
  if (files.length) await upload(files, kind.value);
}

async function onPick(event: Event) {
  const input = event.target as HTMLInputElement;
  const files = Array.from(input.files ?? []);
  input.value = '';
  if (files.length) await upload(files, kind.value);
}
</script>

<style scoped>
.materials-panel {
  background: #f8fafc;
  border-left: 4px solid #8b5cf6;
  padding: 0.7rem 0.8rem;
  border-radius: 6px;
  margin-bottom: 0.75rem;
}
.materials-panel.is-dragging {
  outline: 2px dashed #8b5cf6;
  background: #f5f3ff;
}
.materials-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 25rem), 1fr));
  gap: 0.3rem 0.5rem;
}
.materials-toggle {
  margin-top: 0.4rem;
  padding: 0.25rem 0.45rem;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: #5b21b6;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
}
.materials-toggle:hover {
  background: rgba(139, 92, 246, 0.08);
}
.materials-toggle:focus-visible {
  outline: 2px solid #5b21b6;
  outline-offset: 2px;
}
.material-card {
  display: flex;
  align-items: center;
  min-width: 0;
  gap: 0.25rem;
  padding: 0.1rem 0.25rem;
  border: 1px solid rgba(90, 52, 22, 0.12);
  border-radius: 5px;
  background: rgba(255, 255, 255, 0.62);
}
.material-disclosure {
  flex: 1;
  min-width: 0;
}
.material-summary {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  min-height: 1.55rem;
  cursor: pointer;
  list-style: none;
}
.material-summary::-webkit-details-marker {
  display: none;
}
.material-expand {
  color: #76522f;
  transition: transform 150ms ease;
}
.material-disclosure[open] .material-expand {
  transform: rotate(180deg);
}
.material-kind {
  font-size: 0.7rem;
  text-transform: uppercase;
  background: #ede9fe;
  color: #5b21b6;
  border-radius: 4px;
  padding: 0 0.35rem;
}
.material-kind--web {
  background: #e4f0e9;
  color: #245c42;
}
.material-source-link {
  color: inherit;
  text-decoration: underline;
  text-underline-offset: 0.15em;
}
.material-stats,
.material-error {
  font-size: 0.75rem;
  white-space: nowrap;
}
.material-stats {
  color: #626262;
}
.material-error,
.material-error-detail {
  color: #b3261e;
}
.material-details {
  padding: 0.25rem 0 0.25rem 2.7rem;
  font-size: 0.78rem;
}
.material-error-detail {
  margin: 0.2rem 0 0;
}
.material-topics {
  flex-basis: 100%;
  margin: 0 0 0.2rem;
  font-size: 0.75rem;
  color: #5b21b6;
}
.material-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
@media (max-width: 600px) {
  .materials-list {
    grid-template-columns: 1fr;
  }
  .material-stats {
    font-size: 0.68rem;
  }
}
</style>
