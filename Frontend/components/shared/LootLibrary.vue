<template>
  <!-- Biblioteca de loot (item 17): buscar, filtrar por etiqueta e "usar" (cria uma tarefa nova a partir do pacote). -->
  <v-dialog
    :model-value="modelValue"
    max-width="820"
    content-class="loot-library-dialog-content"
    scrim="rgba(8, 4, 2, 0.6)"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-if="modelValue" class="ll-scroll" role="dialog" aria-label="Biblioteca de loot">
      <ScrollPanel title="Biblioteca de loot" subtitle="o que você já aprendeu" @close="close">
        <div class="ll-search">
          <input
            v-model="query"
            type="search"
            placeholder="Buscar no título, na nota, nos passos…"
            aria-label="Buscar loot"
            @keydown.enter.prevent="load"
          />
          <button type="button" class="ll-btn" @click="load">Buscar</button>
        </div>
        <div v-if="tags.length" class="ll-tags" role="group" aria-label="Etiquetas">
          <button
            v-for="t in tags"
            :key="t.tag"
            type="button"
            class="ll-tag"
            :class="{ 'is-on': tag === t.tag }"
            :aria-pressed="tag === t.tag"
            @click="toggleTag(t.tag)"
          >
            #{{ t.tag }} <small>{{ t.count }}</small>
          </button>
        </div>

        <p v-if="loading && !items.length" class="ll-empty">Abrindo o baú…</p>
        <p v-else-if="!items.length" class="ll-empty">
          {{
            query || tag
              ? 'Nada encontrado com essa busca.'
              : 'O baú está vazio. Ao concluir uma missão difícil, a guilda oferece guardar o que ela ensinou.'
          }}
        </p>
        <ul v-else class="ll-list">
          <li v-for="loot in items" :key="loot._id" class="ll-item">
            <div class="ll-head">
              <strong>{{ loot.title }}</strong>
              <span class="ll-item-tags">
                <span v-for="t in loot.tags" :key="t">#{{ t }}</span>
              </span>
            </div>
            <p v-if="loot.note" class="ll-note">{{ loot.note }}</p>
            <ol v-if="loot.steps.length" class="ll-steps">
              <li v-for="(step, i) in loot.steps" :key="i">{{ step }}</li>
            </ol>
            <p v-if="loot.sourceTaskName" class="ll-source">De: {{ loot.sourceTaskName }}</p>
            <div class="ll-actions">
              <button
                type="button"
                class="ll-btn ll-btn--main"
                :disabled="busyId === loot._id"
                @click="use(loot)"
              >
                Usar numa tarefa nova
              </button>
              <button type="button" class="ll-btn ll-btn--danger" @click="removeLoot(loot)">
                Apagar
              </button>
            </div>
          </li>
        </ul>

        <template #footer>
          <button type="button" class="ll-btn" @click="close">Fechar</button>
        </template>
      </ScrollPanel>
    </div>
  </v-dialog>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import ScrollPanel from '~/components/ui/panels/ScrollPanel.vue';
import { useLoot, type Loot } from '~/composables/useLoot';
import { useTaskStore } from '~/stores/task';
import { notify } from '~/composables/ui/useNotice';
import { askConfirm } from '~/composables/ui/useConfirm';

const props = defineProps<{ modelValue: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();

const { fetchLoot, fetchTags, deleteLoot } = useLoot();
const items = ref<Loot[]>([]);
const tags = ref<Array<{ tag: string; count: number }>>([]);
const query = ref('');
const tag = ref('');
const loading = ref(false);
const busyId = ref<string | null>(null);

const close = () => emit('update:modelValue', false);

async function load() {
  loading.value = true;
  try {
    const [list, allTags] = await Promise.all([
      fetchLoot({ q: query.value, tag: tag.value }),
      fetchTags(),
    ]);
    items.value = list;
    tags.value = allTags;
  } finally {
    loading.value = false;
  }
}

function toggleTag(value: string) {
  tag.value = tag.value === value ? '' : value;
  void load();
}

/** "Usar": cria uma tarefa nova com o título, a nota e os passos do loot. */
async function use(loot: Loot) {
  busyId.value = loot._id;
  try {
    const created = await useTaskStore().createTask({
      name: loot.title,
      description: loot.note || undefined,
      checklist: loot.steps.map((item, order) => ({ item, completed: false, order })),
      ...(loot.projectId ? { project: loot.projectId } : {}),
    } as never);
    if (created) notify(`Tarefa criada a partir do loot: ${loot.title}`, 'success');
    else notify('Não foi possível criar a tarefa agora.', 'error');
  } finally {
    busyId.value = null;
  }
}

async function removeLoot(loot: Loot) {
  const ok = await askConfirm({
    title: 'Apagar loot',
    message: `Apagar "${loot.title}"? O modelo de tarefa criado junto continua nos modelos.`,
    confirmText: 'Apagar',
    danger: true,
  });
  if (ok && (await deleteLoot(loot._id))) {
    items.value = items.value.filter((l) => l._id !== loot._id);
    tags.value = await fetchTags();
  }
}

watch(
  () => props.modelValue,
  (open) => {
    if (open) void load();
  },
  { immediate: true },
);
</script>

<style>
.loot-library-dialog-content {
  height: min(90vh, 880px);
  overflow: visible !important;
  box-shadow: none !important;
  background: transparent !important;
}

@media (max-width: 600px) {
  .loot-library-dialog-content {
    margin: 8px !important;
    max-width: calc(100vw - 16px) !important;
    height: calc(100dvh - 16px);
  }
}
</style>

<style scoped>
.ll-scroll {
  height: 100%;
}

.ll-search {
  display: flex;
  gap: 0.5rem;
  margin-bottom: 0.7rem;
}

.ll-search input {
  flex: 1;
  min-height: 2.3rem;
  padding: 0.3rem 0.6rem;
  border: 1px solid rgba(60, 30, 10, 0.45);
  border-radius: 5px;
  background: rgba(255, 250, 235, 0.85);
  color: inherit;
  font: inherit;
  font-size: 1rem;
}

.ll-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  margin-bottom: 0.9rem;
}

.ll-tag {
  padding: 0.15rem 0.6rem;
  border: 1px solid rgba(60, 30, 10, 0.4);
  border-radius: 999px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 0.85rem;
  cursor: pointer;
}

.ll-tag.is-on {
  color: #fff3d6;
  background: hsl(36, 62%, 30%);
}

.ll-empty {
  margin: 1rem 0;
  font-style: italic;
}

.ll-list {
  display: grid;
  gap: 0.8rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.ll-item {
  padding: 0.7rem 0.8rem;
  border-left: 3px solid rgba(160, 110, 30, 0.55);
  background: rgba(160, 110, 30, 0.08);
}

.ll-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.4rem;
}

.ll-item-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  font-size: 0.82rem;
  opacity: 0.8;
}

.ll-note,
.ll-source {
  margin: 0.35rem 0 0;
}

.ll-source {
  font-size: 0.82rem;
  opacity: 0.75;
}

.ll-steps {
  margin: 0.35rem 0 0;
  padding-left: 1.3rem;
}

.ll-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin-top: 0.5rem;
}

.ll-btn {
  min-height: 2.2rem;
  padding: 0.3rem 0.9rem;
  border: 1px solid rgba(60, 30, 10, 0.55);
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-weight: 700;
  cursor: pointer;
}

.ll-btn:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.ll-btn--main {
  color: #fff3d6;
  background: linear-gradient(180deg, hsl(40, 60%, 36%), hsl(36, 62%, 26%));
}

.ll-btn--danger {
  color: hsl(355, 60%, 30%);
}
</style>
