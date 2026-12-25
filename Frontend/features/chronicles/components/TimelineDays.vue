<!-- Os dias da linha do tempo e o pé dela (carregar mais, vazio ou falha). As cores e o papel são de quem usa. -->
<template>
  <section v-for="day in days" :key="day.key" class="day">
    <h2 :data-day="day.key" tabindex="-1">
      {{ day.label }}<small v-if="day.done">{{ day.done }}</small>
    </h2>
    <ul>
      <li v-for="item in day.items" :key="item.id">
        <svg viewBox="0 0 24 24" role="img" :aria-label="KINDS[item.kind].label">
          <path :d="KINDS[item.kind].path" />
        </svg>
        <div>
          <strong>{{ item.title }}</strong>
          <span v-if="item.project" class="aside"> · {{ item.project }}</span>
          <span v-if="item.ai" class="aside"> · escrito por IA</span>
          <p v-if="item.body">{{ item.body }}</p>
        </div>
      </li>
    </ul>
  </section>

  <p v-if="state === 'loading'" class="note" role="status">Abrindo os registros…</p>
  <div v-else-if="state === 'failed'" class="note" role="alert">
    <p>Não deu para abrir a linha do tempo.</p>
    <button type="button" class="more" @click="emit('retry')">Tentar de novo</button>
  </div>
  <p v-else-if="!days.length" class="note">{{ empty }}</p>
  <button v-if="hasOlder" type="button" class="more" :aria-busy="older === 'loading'" @click="open">
    {{ OLDER[older] }}
  </button>
</template>

<script setup lang="ts">
import { nextTick, watch } from 'vue';
import type { TimelineDay, TimelineItem } from '~/features/chronicles/composables/useTimeline';

const props = defineProps<{
  days: TimelineDay[];
  state: 'loading' | 'ready' | 'failed';
  older: 'idle' | 'loading' | 'failed';
  hasOlder: boolean;
  empty: string;
}>();
const emit = defineEmits<{ retry: []; older: [] }>();

const OLDER = {
  idle: 'Ver dias anteriores',
  loading: 'Buscando…',
  failed: 'Não deu para buscar. Tentar de novo',
};

const KINDS: Record<TimelineItem['kind'], { label: string; path: string }> = {
  task: { label: 'Tarefa concluída', path: 'M4 12.5L10 18L20 6' },
  note: { label: 'Nota', path: 'M4 20L6 14L17 3L21 7L10 18Z M6 14L10 18' },
  memory: {
    label: 'Memória',
    path: 'M12 3L14.6 9L21 9.6L16.2 14L17.6 20.5L12 17L6.4 20.5L7.8 14L3 9.6L9.4 9Z',
  },
  bard: {
    label: 'Crônica do Bardo',
    path: 'M9 18V5L19 3V15 M9 18A3 3 0 1 1 6 15.5A3 3 0 0 1 9 18 M19 15A3 3 0 1 1 16 12.5A3 3 0 0 1 19 15',
  },
  mentor: { label: 'Conversa com o Mestre', path: 'M4 5H20V16H11L6 20V16H4Z' },
  relic: { label: 'Relíquia', path: 'M12 3L20 6V12C20 17 16 20 12 21.5C8 20 4 17 4 12V6Z' },
};

/** O foco estava no botão, que desce com a lista: ele passa para o primeiro dia que chegou. */
function open(event: MouseEvent) {
  const list = (event.currentTarget as HTMLElement).parentElement;
  const known = props.days.length;
  const stop = watch(
    () => props.older,
    async (now) => {
      if (now === 'loading') return;
      stop();
      const first = props.days[known];
      if (!first) return;
      await nextTick();
      list?.querySelector<HTMLElement>(`[data-day="${first.key}"]`)?.focus({ preventScroll: true });
    },
  );
  emit('older');
}
</script>

<style scoped>
h2 {
  display: flex;
  gap: 0.6em;
  align-items: baseline;
  justify-content: space-between;
  margin: 0 0 0.2em;
  border-bottom: 1px solid #2e150355;
  color: #8e1408;
  break-after: avoid;
}

/* o foco só marca onde a leitura continua */
h2:focus {
  outline: none;
}

small {
  flex: none;
  color: #2e1503;
  font-size: 0.8em;
}

ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  display: flex;
  gap: 0.45em;
  padding: 0.1em 0;
  break-inside: avoid;
}

li > div {
  min-width: 0;
  overflow-wrap: anywhere;
}

li p {
  margin: 0;
  white-space: pre-line;
}

svg {
  flex: none;
  width: 1em;
  height: 1em;
  margin-top: 0.18em;
  fill: none;
  stroke: #8e1408;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2.4;
}

.aside {
  font-style: italic;
  font-weight: 400;
}

.note {
  margin: 0;
  font-style: italic;
}

.more {
  color: var(--more, #8e1408);
  text-decoration: underline;
}

.more:focus-visible {
  outline: 2px dotted currentColor;
  outline-offset: 2px;
}
</style>
