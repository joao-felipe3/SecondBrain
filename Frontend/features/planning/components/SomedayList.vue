<!-- "Um dia": o que foi guardado para depois, pensamentos e tarefas juntos, do mais novo para o mais antigo. -->
<template>
  <p v-if="failed" class="empty" role="alert">
    Não foi possível abrir a lista agora.
    <button type="button" class="text-btn" @click="load">Tentar de novo</button>
  </p>
  <p v-else-if="loading && !items.length" class="empty">Procurando…</p>
  <p v-else-if="!items.length" class="empty">Nada guardado para depois.</p>
  <ul v-else class="list">
    <li v-for="item in shown" :key="item.id" class="item">
      <span class="name">
        {{ item.name }}
        <small>{{ detailOf(item) }}</small>
      </span>
      <button
        type="button"
        class="btn"
        :aria-label="`Trazer de volta “${item.name}”`"
        :disabled="busy !== null"
        @click="bringBack(item)"
      >
        {{ busy === item.id ? 'Trazendo…' : 'Trazer de volta' }}
      </button>
      <button
        type="button"
        class="text-btn"
        :aria-label="`Apagar “${item.name}”`"
        @click="discard(item)"
      >
        Apagar
      </button>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useSomeday, type SomedayItem } from '~/composables/useSomeday';
import { useProjectStore } from '~/stores/project';

const props = defineProps<{ limit?: number }>();

const projectStore = useProjectStore();
const { items, loading, failed, busy, load, bringBack, discard } = useSomeday();
const shown = computed(() => items.value.slice(0, props.limit ?? items.value.length));

const projectNames = computed(
  () => new Map((projectStore.projects as any[]).map((p) => [String(p._id), String(p.name ?? '')])),
);
const detailOf = ({ kind, projectId, since }: SomedayItem): string =>
  [
    kind === 'thought' ? 'Da Descarga' : projectNames.value.get(projectId ?? ''),
    since && `desde ${since.split('-').reverse().join('/')}`,
  ]
    .filter(Boolean)
    .join(' · ');
</script>

<style scoped>
.empty {
  margin: 0 0 0.5rem;
  font-size: 1.3rem;
  font-style: italic;
  color: var(--ink-soft);
}

.list {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem 0.8rem;
  padding: 0.6rem 0.75rem;
  border: 2px solid rgba(36, 16, 2, 0.4);
  border-radius: 7px 11px 8px 10px;
  background: rgba(255, 247, 222, 0.62);
}

.name {
  flex: 1 1 12rem;
  min-width: 0;
  overflow-wrap: anywhere;
  font-size: 1.3rem;
  line-height: 1.2;
}

.name small {
  display: block;
  font-size: 1rem;
  color: var(--ink-soft);
}

/* a mesma faixa vermelha da Revisão da Semana */
.btn {
  padding: 0.3rem 1.2rem;
  border: 0;
  background:
    linear-gradient(180deg, rgba(255, 225, 190, 0.18), transparent 45%),
    linear-gradient(180deg, #8f2a1b, #5a130b);
  clip-path: polygon(0 0, 100% 0, 94% 50%, 100% 100%, 0 100%, 6% 50%);
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.2rem;
  color: #f8e3b4;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
  cursor: pointer;
}

.btn:hover:not(:disabled) {
  filter: brightness(1.15);
}

.btn:disabled {
  opacity: 0.6;
  cursor: default;
}

/* o recorte da faixa esconderia o contorno do foco */
.btn:focus-visible {
  text-decoration: underline;
  text-underline-offset: 4px;
  filter: brightness(1.25);
}

.text-btn {
  border: 0;
  background: none;
  font: inherit;
  font-size: 1.15rem;
  color: var(--ink-soft);
  text-decoration: underline;
  text-underline-offset: 4px;
  cursor: pointer;
}

/* no celular, como os outros botões e nomes da página */
html.is-phone .empty,
html.is-phone .name,
html.is-phone .btn,
html.is-phone .text-btn {
  font-family: inherit;
  font-size: 1rem;
}

html.is-phone .name small {
  font-size: 0.875rem;
}

html.is-phone .btn,
html.is-phone .text-btn {
  min-height: 44px;
}

html.is-phone .btn {
  border-radius: 8px;
  clip-path: none;
}
</style>
