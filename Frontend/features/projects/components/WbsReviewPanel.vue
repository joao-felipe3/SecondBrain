<template>
  <div class="wbs-review" data-testid="wbs-review">
    <div class="d-flex align-center mb-2">
      <span class="text-caption text-medium-emphasis">
        Confira o plano antes de salvar: renomeie ou recuse o que não faz sentido.
      </span>
      <v-spacer />
      <v-btn v-if="undoStack.length" size="x-small" variant="text" data-testid="wbs-undo" @click="undo">
        Desfazer recusa ({{ undoStack.length }})
      </v-btn>
    </div>

    <ul class="review-rows">
      <li
        v-for="row in rows"
        :key="row.key"
        :style="{ paddingLeft: `${row.depth * 1.25}rem` }"
        :class="['review-row', `level-${row.node.level}`]"
        data-testid="wbs-row"
      >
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
          title="Clique para renomear"
          @click="startRename(row)"
        >
          {{ row.node.name }}
        </button>

        <v-chip
          v-if="row.node.estimatedHours"
          size="x-small"
          :color="row.isLeaf && !isValidHours(row.node.estimatedHours) ? 'warning' : 'success'"
        >
          {{ row.node.estimatedHours }}h
        </v-chip>

        <v-chip
          v-for="source in row.node.sources ?? []"
          :key="source"
          size="x-small"
          variant="outlined"
          color="deep-purple"
          data-testid="wbs-source"
        >
          📚 {{ source }}
        </v-chip>

        <v-btn
          icon="mdi-close"
          size="x-small"
          variant="text"
          :disabled="!canReject(row)"
          :title="canReject(row) ? 'Recusar' : 'Última do grupo: recuse a entrega inteira'"
          :aria-label="`Recusar ${row.node.name}`"
          data-testid="wbs-reject"
          @click="reject(row)"
        />
        <p v-if="row.node.description" class="review-desc">{{ row.node.description }}</p>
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
</script>

<style scoped>
.review-rows {
  list-style: none;
  margin: 0;
  padding: 0;
  max-height: 400px;
  overflow-y: auto;
}
.review-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.4rem;
  padding-top: 0.15rem;
  padding-bottom: 0.15rem;
}
.review-row.level-1 .review-name {
  font-weight: 700;
}
.review-name {
  background: none;
  border: 0;
  padding: 0;
  text-align: left;
  cursor: text;
  font: inherit;
  color: inherit;
}
.review-name:hover {
  text-decoration: underline dotted;
}
.review-desc {
  flex-basis: 100%;
  margin: 0 0 0.2rem;
  font-size: 0.75rem;
  color: #64748b;
}
.review-edit {
  min-width: 14rem;
  padding: 0 0.3rem;
  border: 1px solid #94a3b8;
  border-radius: 4px;
  font: inherit;
}
</style>
