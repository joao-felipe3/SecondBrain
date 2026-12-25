<template>
  <!-- A nota para ler: os elementos nascem do texto já separado (`readNote`), nunca de HTML pronto -->
  <div class="note-text">
    <template v-for="line in lines" :key="line.line">
      <label v-if="line.kind === 'check'" class="check" :class="{ 'is-done': line.done }">
        <input type="checkbox" :checked="line.done" @change="emit('toggle', line.line)" />
        <NoteSpans :spans="line.spans" />
      </label>
      <h3 v-else-if="line.kind === 'heading'"><NoteSpans :spans="line.spans" /></h3>
      <p v-else :class="`is-${line.kind}`"><NoteSpans :spans="line.spans" /></p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, h } from 'vue';
import { readNote, type NoteSpan } from '~/composables/utils/notes';

const props = defineProps<{ body: string }>();
const emit = defineEmits<{ toggle: [line: number] }>();
const lines = computed(() => readNote(props.body));

const NoteSpans = ({ spans }: { spans: NoteSpan[] }) =>
  h(
    'span',
    spans.map(({ text, bold, href }) => {
      if (href) return h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);
      return bold ? h('strong', text) : text;
    }),
  );
NoteSpans.props = ['spans'];
</script>

<style scoped>
.note-text {
  overflow-wrap: anywhere;
  font-size: 1.3rem;
  line-height: 1.35;
}

p {
  margin: 0;
  white-space: pre-wrap;
}

h3 {
  margin: 0.5rem 0 0.2rem;
  font-size: 1.5rem;
  font-weight: 700;
  line-height: 1.2;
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
  .note-text {
    font-size: 1.05rem;
  }

  h3 {
    font-size: 1.2rem;
  }

  .check {
    min-height: 44px;
    padding: 0.5rem 0;
  }
}
</style>
