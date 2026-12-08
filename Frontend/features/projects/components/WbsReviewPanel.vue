<template>
  <div class="wbs-review" data-testid="wbs-review">
    <div class="review-tools">
      <span class="review-hint">Clique no nome ou nas horas para editar.</span>
      <v-spacer />
      <v-btn v-if="undoStack.length" size="x-small" variant="text" data-testid="wbs-undo" @click="undo">
        Desfazer recusa ({{ undoStack.length }})
      </v-btn>
      <label class="review-toggle">
        <input v-model="showDescriptions" type="checkbox" data-testid="wbs-show-desc" />
        Descrições
      </label>
      <button type="button" class="review-link" data-testid="wbs-collapse-all" @click="toggleAll">
        {{ allCollapsed ? 'Expandir tudo' : 'Recolher tudo' }}
      </button>
    </div>

    <ul class="review-rows">
      <li
        v-for="row in visibleRows"
        :key="row.key"
        :style="{ paddingLeft: `${row.depth * 1}rem` }"
        :class="['review-row', `level-${row.node.level}`]"
        data-testid="wbs-row"
      >
        <button
          v-if="row.depth === 0 && !row.isLeaf"
          type="button"
          class="review-fold"
          :aria-expanded="!collapsed.has(row.node.name)"
          :aria-label="`${collapsed.has(row.node.name) ? 'Expandir' : 'Recolher'} ${row.node.name}`"
          data-testid="wbs-fold"
          @click="toggleGroup(row)"
        >
          {{ collapsed.has(row.node.name) ? '▸' : '▾' }}
        </button>
        <span v-else-if="row.depth === 0" class="review-fold-gap" aria-hidden="true" />

        <input
          v-if="editing === row.key"
          v-model="draft"
          class="review-edit"
          :aria-label="`Renomear ${row.node.name}`"
          @keydown.enter.prevent="commitRename(row)"
          @keydown.esc.prevent="editing = ''"
          @blur="commitRename(row)"
        />
        <button
          v-else
          type="button"
          class="review-name"
          :title="`${row.node.name} (clique para renomear)`"
          @click="startRename(row)"
        >
          {{ row.node.name }}
        </button>

        <input
          v-if="editingHours === row.key"
          v-model="hoursDraft"
          type="number"
          min="1"
          step="1"
          class="review-edit review-edit-hours"
          :aria-label="`Horas de ${row.node.name}`"
          @keydown.enter.prevent="commitHours(row)"
          @keydown.esc.prevent="editingHours = ''"
          @blur="commitHours(row)"
        />
        <button
          v-else-if="row.isLeaf"
          type="button"
          class="review-hours"
          title="Clique para ajustar as horas"
          :aria-label="`Ajustar horas de ${row.node.name}: ${row.node.estimatedHours}h`"
          data-testid="wbs-hours"
          @click="startHours(row)"
        >
          <v-chip size="x-small" :color="isValidHours(row.node.estimatedHours) ? 'success' : 'warning'">
            {{ row.node.estimatedHours }}h
          </v-chip>
        </button>
        <v-chip v-else-if="row.node.estimatedHours" size="x-small" color="success">
          {{ shown(row.node.estimatedHours) }}h
        </v-chip>

        <v-chip
          v-for="source in row.node.sources ?? []"
          :key="source"
          class="review-source"
          size="x-small"
          variant="outlined"
          color="deep-purple"
          :title="source"
          data-testid="wbs-source"
        >
          📚 {{ source }}
        </v-chip>

        <v-btn
          icon="mdi-close"
          size="x-small"
          variant="text"
          density="comfortable"
          :disabled="!canReject(row)"
          :title="canReject(row) ? 'Recusar' : 'Última do grupo: recuse a entrega inteira'"
          :aria-label="`Recusar ${row.node.name}`"
          data-testid="wbs-reject"
          @click="reject(row)"
        />
        <p v-if="showDescriptions && row.node.description" class="review-desc">
          {{ row.node.description }}
        </p>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  insertAt,
  isValidHours,
  removeAt,
  renameAt,
  setHoursAt,
  type NodePath,
  type WBSNodeUI,
} from '~/features/projects/composables/planningTree';

const props = defineProps<{ nodes: WBSNodeUI[] }>();
const emit = defineEmits<{ (e: 'update:nodes', nodes: WBSNodeUI[]): void }>();

interface Row {
  key: string;
  path: NodePath;
  depth: number;
  node: WBSNodeUI;
  isLeaf: boolean;
  siblings: number;
}

const rows = computed<Row[]>(() => {
  const out: Row[] = [];
  const walk = (list: WBSNodeUI[], path: NodePath) => {
    list.forEach((node, index) => {
      const here = [...path, index];
      out.push({
        key: here.join('.'),
        path: here,
        depth: path.length,
        node,
        isLeaf: !node.children?.length,
        siblings: list.length,
      });
      if (node.children?.length) walk(node.children, here);
    });
  };
  walk(props.nodes, []);
  return out;
});

// Entregas recolhidas (pelo nome: os índices mudam quando um pacote é recusado)
const collapsed = ref(new Set<string>());
const showDescriptions = ref(false);
const groupNames = computed(() => props.nodes.filter((n) => n.children?.length).map((n) => n.name));
const allCollapsed = computed(
  () => groupNames.value.length > 0 && groupNames.value.every((name) => collapsed.value.has(name)),
);

function toggleGroup(row: Row) {
  const next = new Set(collapsed.value);
  if (!next.delete(row.node.name)) next.add(row.node.name);
  collapsed.value = next;
}

function toggleAll() {
  collapsed.value = allCollapsed.value ? new Set() : new Set(groupNames.value);
}

/** As linhas na tela: o que está dentro de uma entrega recolhida some. */
const visibleRows = computed(() =>
  rows.value.filter((row) => {
    if (row.depth === 0) return true;
    const group = props.nodes[row.path[0]!];
    return !(group && collapsed.value.has(group.name));
  }),
);

const shown = (hours: number) => Math.round((Number(hours) || 0) * 10) / 10;

const undoStack = ref<{ path: NodePath; node: WBSNodeUI }[]>([]);
const editing = ref('');
const draft = ref('');

/** Uma entrega pode sempre ser recusada; um pacote não pode ser o último da sua entrega. */
const canReject = (row: Row) => row.path.length === 1 || row.siblings > 1;

function reject(row: Row) {
  const { nodes, removed } = removeAt(props.nodes, row.path);
  if (!removed) return;
  undoStack.value.push({ path: row.path, node: removed });
  emit('update:nodes', nodes);
}

function undo() {
  const last = undoStack.value.pop();
  if (last) emit('update:nodes', insertAt(props.nodes, last.path, last.node));
}

function startRename(row: Row) {
  editing.value = row.key;
  draft.value = row.node.name;
}

function commitRename(row: Row) {
  if (editing.value !== row.key) return;
  editing.value = '';
  if (draft.value.trim() && draft.value.trim() !== row.node.name) {
    emit('update:nodes', renameAt(props.nodes, row.path, draft.value));
  }
}

const editingHours = ref('');
const hoursDraft = ref<string | number>('');

function startHours(row: Row) {
  editingHours.value = row.key;
  hoursDraft.value = row.node.estimatedHours;
}

function commitHours(row: Row) {
  if (editingHours.value !== row.key) return;
  editingHours.value = '';
  const next = setHoursAt(props.nodes, row.path, Number(hoursDraft.value));
  if (next !== props.nodes) emit('update:nodes', next);
}
</script>

<style scoped>
.wbs-review {
  display: flex;
  flex-direction: column;
  min-height: 0;
  flex: 1 1 auto;
}
.review-tools {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-bottom: 0.3rem;
  font-size: 0.75rem;
}
.review-hint {
  color: #64748b;
}
.review-toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  cursor: pointer;
}
.review-link {
  background: none;
  border: 0;
  padding: 0;
  font: inherit;
  color: #2563eb;
  text-decoration: underline;
  cursor: pointer;
}
.review-rows {
  list-style: none;
  margin: 0;
  padding: 0.25rem 0.4rem;
  flex: 1 1 auto;
  min-height: 6rem;
  overflow-y: auto;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  background: #fafbfc;
}
.review-row {
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  gap: 0.3rem;
  min-width: 0;
  padding-top: 0.05rem;
  padding-bottom: 0.05rem;
  font-size: 0.82rem;
  line-height: 1.25;
}
.review-row.level-1 {
  margin-top: 0.2rem;
  font-weight: 700;
}
.review-fold,
.review-fold-gap {
  flex: 0 0 1rem;
  width: 1rem;
  background: none;
  border: 0;
  padding: 0;
  font: inherit;
  color: #475569;
  cursor: pointer;
}
.review-name {
  flex: 1 1 0;
  min-width: 3rem;
  overflow: hidden;
  background: none;
  border: 0;
  padding: 0;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: text;
  font: inherit;
  color: inherit;
}
.review-name:hover {
  text-decoration: underline dotted;
}
.review-source {
  flex: 0 1 auto;
  max-width: 8rem;
  overflow: hidden;
}
.review-desc {
  flex-basis: 100%;
  margin: 0 0 0.2rem;
  padding-left: 1.3rem;
  font-size: 0.72rem;
  font-weight: 400;
  color: #64748b;
}
.review-row:has(.review-desc) {
  flex-wrap: wrap;
}
.review-edit {
  flex: 1 1 0;
  min-width: 6rem;
  padding: 0 0.3rem;
  border: 1px solid #94a3b8;
  border-radius: 4px;
  font: inherit;
}
.review-edit.review-edit-hours {
  flex: 0 0 auto;
  min-width: 0;
  width: 4.5rem;
}
.review-hours {
  flex: 0 0 auto;
  background: none;
  border: 0;
  padding: 0;
  cursor: text;
  font: inherit;
  color: inherit;
}
</style>
