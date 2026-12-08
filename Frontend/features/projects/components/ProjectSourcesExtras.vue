<template>
  <!-- Fontes da web com citação; as perguntas ficam no capítulo "Conversa" -->
  <section class="sources-block" data-testid="web-sources">
    <h4 class="sources-title">🌐 Fontes da web</h4>
    <p v-if="!sources.web.value.length" class="sources-hint">
      Nenhuma pesquisa guardada nos últimos 30 dias.
    </p>
    <article v-for="research in sources.web.value" :key="research.kind" class="sources-card">
      <strong>{{ RESEARCH_TITLES[research.kind] }}</strong>
      <ul v-if="webLinks(research.sources).length" class="sources-links">
        <li v-for="link in webLinks(research.sources)" :key="link.url">
          <a :href="link.url" target="_blank" rel="noopener noreferrer">{{ link.title || link.url }}</a>
        </li>
      </ul>
      <p v-else class="sources-hint">A busca não registrou links para este texto.</p>
      <details>
        <summary>Ler o resumo da pesquisa</summary>
        <ResearchText :text="research.text" />
      </details>
    </article>
    <template v-if="!sources.hasMethod.value">
      <button
        type="button"
        class="sources-btn"
        :disabled="sources.searching.value"
        data-testid="web-search"
        @click="sources.search()"
      >
        {{ sources.searching.value ? 'Pesquisando…' : 'Buscar fontes sobre o melhor método' }}
      </button>
      <p class="sources-hint">Usa o modelo forte: 1 busca por dia, guardada por 30 dias.</p>
    </template>
    <p v-if="sources.webError.value" class="sources-error" data-testid="web-error">
      {{ sources.webError.value }}
    </p>
  </section>
</template>

<script setup lang="ts">
import { onMounted } from 'vue';
import ResearchText from '~/features/projects/components/ResearchText.vue';
import { webLinks } from '~/features/projects/composables/usePlanResearch';
import { RESEARCH_TITLES, useProjectSources } from '~/features/projects/composables/useProjectSources';

const props = defineProps<{ projectId: string }>();
const sources = useProjectSources(() => props.projectId);
onMounted(() => sources.load());
</script>

<style scoped>
.sources-block {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding-top: 0.6rem;
  border-top: 1px solid rgba(90, 52, 22, 0.25);
  color: #4a3520;
}
.sources-title {
  margin: 0;
  font-size: 1rem;
}
.sources-card {
  padding: 0.55rem 0.7rem;
  border: 1px solid rgba(90, 52, 22, 0.22);
  border-radius: 8px;
  background: #fffaf0;
  font-size: 0.86rem;
}
.sources-links {
  margin: 0.3rem 0;
  padding-left: 1.1rem;
  overflow-wrap: anywhere;
}
.sources-hint {
  margin: 0;
  font-size: 0.78rem;
  color: #6b4a2b;
}
.sources-error {
  margin: 0;
  font-size: 0.82rem;
  color: #9a2a1a;
}
.sources-btn {
  align-self: flex-start;
  padding: 0.35rem 0.9rem;
  border-radius: 6px;
  background: #5a3416;
  color: #fff3d6;
  font-size: 0.82rem;
}
.sources-btn:disabled {
  opacity: 0.5;
}
</style>
