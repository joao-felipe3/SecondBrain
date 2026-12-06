<template>
  <!--
    Biblioteca de loot (item 17): o tesouro da guilda. Abre como o interior do baú: veludo escuro, a luz do ouro
    descendo do alto e cada loot como um item de RPG, com raridade, emblema, a nota como texto de lore e os passos.
    Buscar, filtrar por etiqueta e "usar" (cria uma tarefa nova a partir do pacote).
  -->
  <v-dialog
    :model-value="modelValue"
    max-width="1000"
    content-class="loot-library-dialog-content"
    scrim="rgba(6, 2, 2, 0.72)"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-if="modelValue" class="ll-vault" role="dialog" aria-label="Biblioteca de loot">
      <!-- luz, raios e poeira: só enfeite -->
      <div class="ll-light" aria-hidden="true">
        <div class="ll-rays" />
        <span v-for="(d, i) in DUST" :key="i" class="ll-dust" :style="d" />
      </div>
      <div class="ll-flash" aria-hidden="true" />
      <svg
        v-for="corner in CORNERS"
        :key="corner"
        class="ll-corner"
        :class="`ll-corner--${corner}`"
        viewBox="0 0 64 64"
        aria-hidden="true"
      >
        <path
          d="M4 60 V14 Q4 4 14 4 H60"
          fill="none"
          stroke="currentColor"
          stroke-width="3"
          stroke-linecap="round"
        />
        <path
          d="M11 52 V20 Q11 11 20 11 H52"
          fill="none"
          stroke="currentColor"
          stroke-width="1.4"
          opacity="0.7"
        />
        <path d="M14 14 l7 -3 l3 7 l-7 3 z" fill="currentColor" />
        <circle cx="4" cy="60" r="3" fill="currentColor" />
        <circle cx="60" cy="4" r="3" fill="currentColor" />
      </svg>

      <button type="button" class="ll-close" aria-label="Fechar" @click="close">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M6 6 L18 18 M18 6 L6 18"
            stroke="currentColor"
            stroke-width="2.6"
            stroke-linecap="round"
          />
        </svg>
      </button>

      <header class="ll-header">
        <p class="ll-kicker">Tesouro da guilda</p>
        <h2 class="ll-title">Biblioteca de loot</h2>
        <svg class="ll-divider" viewBox="0 0 320 20" aria-hidden="true">
          <path d="M4 10 H128" stroke="currentColor" stroke-width="1.5" />
          <path d="M192 10 H316" stroke="currentColor" stroke-width="1.5" />
          <path d="M136 10 l12 -7 l12 7 l-12 7 z" fill="none" stroke="currentColor" stroke-width="1.5" />
          <path d="M152 10 l8 -5 l8 5 l-8 5 z" fill="currentColor" />
          <path d="M168 10 l12 -7 l12 7 l-12 7 z" fill="none" stroke="currentColor" stroke-width="1.5" />
          <circle cx="4" cy="10" r="2.5" fill="currentColor" />
          <circle cx="316" cy="10" r="2.5" fill="currentColor" />
        </svg>
        <p class="ll-subtitle">tudo o que as suas missões renderam</p>
        <div class="ll-tabs" role="tablist" aria-label="Seções do tesouro">
          <button
            v-for="t in TABS"
            :key="t.id"
            type="button"
            role="tab"
            class="ll-tab"
            :class="{ 'is-active': tab === t.id }"
            :aria-selected="tab === t.id"
            @click="tab = t.id"
          >
            {{ t.label }}
          </button>
        </div>
        <div v-if="tab === 'modelos' && items.length" class="ll-stats">
          <span
            ><b>{{ items.length }}</b> {{ items.length === 1 ? 'tesouro' : 'tesouros' }}</span
          >
          <span class="ll-stats-dot" aria-hidden="true">◆</span>
          <span
            ><b>{{ stepsTotal }}</b> {{ stepsTotal === 1 ? 'passo guardado' : 'passos guardados' }}</span
          >
          <span class="ll-stats-dot" aria-hidden="true">◆</span>
          <span
            ><b>{{ tags.length }}</b> {{ tags.length === 1 ? 'etiqueta' : 'etiquetas' }}</span
          >
        </div>
      </header>

      <div v-if="tab === 'butins'" class="ll-body">
        <LootCollection />
      </div>

      <LootLibraryToolbar
        v-if="tab === 'modelos'"
        v-model:query="query"
        :tag="tag"
        :tags="tags"
        @search="load"
        @toggle-tag="toggleTag"
      />

      <div v-if="tab === 'modelos'" class="ll-body">
        <p v-if="loading && !items.length" class="ll-loading">
          <i class="ll-gem ll-gem--spin" aria-hidden="true" />Abrindo o baú…
        </p>

        <p v-else-if="!items.length && (query || tag)" class="ll-none">
          Nada encontrado com essa busca. O baú guarda outras coisas.
        </p>

        <LootLibraryEmpty v-else-if="!items.length" />

        <ul v-else class="ll-list">
          <LootCard
            v-for="(loot, i) in items"
            :key="loot._id"
            :loot="loot"
            :index="i"
            :busy="busyId === loot._id"
            :expanded="expanded.has(loot._id)"
            @use="use"
            @remove="removeLoot"
            @toggle-steps="toggleSteps"
          />
        </ul>
      </div>
    </div>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { useLoot, type Loot } from '~/composables/useLoot';
import LootLibraryToolbar from '~/features/loot/components/LootLibraryToolbar.vue';
import LootLibraryEmpty from '~/features/loot/components/LootLibraryEmpty.vue';
import LootCard from '~/features/loot/components/LootCard.vue';
import LootCollection from '~/features/loot/components/LootCollection.vue';
import { useTaskStore } from '~/stores/task';
import { notify } from '~/composables/ui/useNotice';
import { askConfirm } from '~/composables/ui/useConfirm';

const props = defineProps<{ modelValue: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();

const CORNERS = ['tl', 'tr', 'bl', 'br'] as const;

const TABS = [
  { id: 'butins', label: 'Butins' },
  { id: 'modelos', label: 'Modelos guardados' },
] as const;
const tab = ref<(typeof TABS)[number]['id']>('butins');

/** poeira dourada flutuando na luz do baú: posições fixas (a mesma em toda abertura) */
const DUST = Array.from({ length: 16 }, (_, i) => {
  const r = (n: number) => {
    const x = Math.sin((i + 1) * 12.9898 + n * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  return {
    left: `${8 + r(1) * 84}%`,
    top: `${4 + r(2) * 46}%`,
    '--size': `${2 + r(3) * 3}px`,
    '--drift': `${(r(4) - 0.5) * 60}px`,
    animationDuration: `${7 + r(5) * 8}s`,
    animationDelay: `${-r(6) * 12}s`,
  };
});

const { fetchLoot, fetchTags, deleteLoot } = useLoot();
const items = ref<Loot[]>([]);
const tags = ref<Array<{ tag: string; count: number }>>([]);
const query = ref('');
const tag = ref('');
const loading = ref(false);
const busyId = ref<string | null>(null);
const expanded = reactive(new Set<string>());

const stepsTotal = computed(() => items.value.reduce((sum, l) => sum + l.steps.length, 0));

function toggleSteps(id: string) {
  if (expanded.has(id)) expanded.delete(id);
  else expanded.add(id);
}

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
  height: min(90vh, 900px);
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

<style scoped src="./loot-library-shared.css"></style>

<style scoped src="./LootLibrary.css"></style>
