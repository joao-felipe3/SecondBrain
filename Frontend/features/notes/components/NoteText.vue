<template>
  <!-- A nota para ler: os elementos nascem do texto já separado (`readNote`), nunca de HTML pronto -->
  <div class="note-text">
    <template v-for="line in lines" :key="line.line">
      <label
        v-if="line.kind === 'check'"
        class="check"
        :class="[{ 'is-done': line.done }, depthClass(line.depth)]"
      >
        <input type="checkbox" :checked="line.done" @change="emit('toggle', line.line)" />
        <NoteSpans :spans="line.spans" />
      </label>
      <component :is="headingTag(line.level)" v-else-if="line.kind === 'heading'">
        <NoteSpans :spans="line.spans" />
      </component>
      <hr v-else-if="line.kind === 'rule'" />
      <table v-else-if="line.kind === 'table'">
        <thead>
          <tr>
            <th v-for="(cell, i) in line.rows![0]" :key="i"><NoteSpans :spans="cell" /></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, r) in line.rows!.slice(1)" :key="r">
            <td v-for="(cell, i) in row" :key="i" :data-label="textOf(line.rows![0]![i]!)">
              <NoteSpans :spans="cell" />
            </td>
          </tr>
        </tbody>
      </table>
      <p
        v-else-if="line.kind !== 'fence' && line.kind !== 'table-part'"
        :class="[`is-${line.kind}`, depthClass(line.depth)]"
        :data-marker="line.marker"
      >
        <NoteSpans :spans="line.spans" />
      </p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, h, type VNode } from 'vue';
import { readNote, type NoteSpan } from '~/composables/utils/notes';

const props = defineProps<{ body: string }>();
const emit = defineEmits<{ toggle: [line: number] }>();
const lines = computed(() => readNote(props.body));

const textOf = (spans: NoteSpan[]) => spans.map(({ text }) => text).join('');
const headingTag = (level = 1) => `h${Math.min(6, level + 2)}`;
const depthClass = (depth?: number) => (depth ? `depth-${depth}` : '');

const spanNode = ({ text, bold, italic, strike, code, href }: NoteSpan) => {
  let node: VNode | string = code ? h('code', text) : text;
  if (bold) node = h('strong', node);
  if (italic) node = h('em', node);
  if (strike) node = h('s', node);
  return href ? h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, [node]) : node;
};
const NoteSpans = ({ spans }: { spans: NoteSpan[] }) => h('span', spans.map(spanNode));
NoteSpans.props = ['spans'];
</script>

<style scoped>
.note-text {
  overflow-wrap: anywhere;
  font-size: 1.05rem;
  line-height: 1.6;
}

p {
  margin: 0;
  white-space: pre-wrap;
}

h3,
h4,
h5,
h6 {
  margin: 0.5rem 0 0.2rem;
  font-weight: 600;
  line-height: 1.3;
}

h3 {
  font-size: 1.35rem;
}

h4 {
  font-size: 1.18rem;
}

h5,
h6 {
  font-size: 1.05rem;
}

hr {
  margin: 0.6rem 0;
  border: 0;
  border-top: 1px solid #a98a5d;
}

table {
  width: 100%;
  margin: 0.6rem 0;
  border-collapse: collapse;
  font-size: 0.95em;
  line-height: 1.45;
}

th,
td {
  padding: 0.35rem 0.6rem;
  border: 1px solid #a98a5d;
  text-align: left;
  vertical-align: top;
}

th {
  background: #f3e6c8;
  font-weight: 600;
}

.is-number {
  position: relative;
  padding-left: 1.8rem;
}

.is-number::before {
  content: attr(data-marker) '.';
  position: absolute;
  left: 0.1rem;
}

.is-quote {
  padding-left: 0.8rem;
  border-left: 3px solid #a98a5d;
  font-style: italic;
}

.is-code,
code {
  background: #f3e6c8;
  font-family: ui-monospace, Consolas, monospace;
  font-size: 0.92em;
}

.is-code {
  min-height: 1.5em;
  padding: 0 0.7rem;
}

code {
  padding: 0.05rem 0.25rem;
  border-radius: 4px;
}

.depth-1 {
  margin-left: 1.3rem;
}

.depth-2 {
  margin-left: 2.6rem;
}

.depth-3 {
  margin-left: 3.9rem;
}

.is-blank {
  height: 0.8rem;
}

.is-item {
  position: relative;
  padding-left: 1.2rem;
}

.is-item::before {
  content: '•';
  position: absolute;
  left: 0.3rem;
}

.check {
  display: flex;
  align-items: flex-start;
  gap: 0.6rem;
  min-height: 2rem;
  padding: 0.15rem 0;
  cursor: pointer;
}

.check input {
  flex: none;
  width: 1.35rem;
  height: 1.35rem;
  margin: 0.2rem 0 0;
  accent-color: #7d2418;
  cursor: pointer;
}

.check input:focus-visible {
  outline: 2px solid #8e1408;
  outline-offset: 2px;
}

.check.is-done {
  text-decoration: line-through;
  color: var(--ink-soft);
}

.note-text :deep(a) {
  color: #7a1c0c;
}

@media (max-width: 600px) {
  /* colunas de texto não cabem lado a lado: cada linha vira um bloco, com o nome da coluna em cima de cada parte */
  table,
  tbody,
  tr,
  td {
    display: block;
  }

  thead {
    display: none;
  }

  tr {
    margin-bottom: 0.7rem;
    border: 1px solid #a98a5d;
    border-radius: 8px;
    overflow: hidden;
  }

  td {
    border: 0;
  }

  td:first-child {
    background: #f3e6c8;
    font-weight: 600;
  }

  td:not(:first-child)::before {
    content: attr(data-label);
    display: block;
    font-size: 0.82rem;
    font-weight: 600;
    color: #75583a;
  }

  .check {
    min-height: 44px;
    padding: 0.5rem 0;
  }
}
</style>
