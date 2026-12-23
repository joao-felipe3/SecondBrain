<template>
  <!-- Prova de que os materiais entraram (ou não) no que a IA recebeu nesta etapa -->
  <div
    v-if="used !== undefined"
    class="materials-badge"
    :data-used="used ? 'yes' : 'no'"
    data-testid="materials-used"
  >
    <template v-if="used">
      <strong>📚 Baseado em:</strong>
      <span v-if="files.length">{{ files.join(' · ') }}</span>
      <span v-if="webSources.length" class="materials-links">
        · Fontes web:
        <a
          v-for="source in webSources"
          :key="source.url"
          :href="source.url"
          target="_blank"
          rel="noopener noreferrer"
        >
          {{ source.title }}
        </a>
      </span>
      <span v-if="used.topics.length" data-testid="materials-used-topics">
        · {{ used.topics.length }} tópico(s) de prova:
        {{ used.topics.slice(0, 6).map(topicLabel).join(', ') }}{{ used.topics.length > 6 ? '…' : '' }}
      </span>
    </template>
    <span v-else class="text-medium-emphasis">📚 Nenhum material entrou nesta etapa.</span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { webLinks } from '~/features/projects/composables/usePlanResearch';
import type { MaterialsUsed } from '~/features/projects/composables/useProjectMaterials';

// `undefined`: a etapa ainda não respondeu (não mostra nada); `null`: respondeu sem usar materiais
const props = defineProps<{ used?: MaterialsUsed | null }>();

/** "aula.pdf p.3, p.7 · prova.pdf p.1": páginas agrupadas por arquivo. */
const files = computed(() => {
  const byFile = new Map<string, number[]>();
  for (const s of props.used?.sources ?? []) {
    byFile.set(s.material, [...(byFile.get(s.material) ?? []), s.page]);
  }
  return [...byFile.entries()].map(
    ([name, pages]) =>
      `${name} ${pages
        .sort((a, b) => a - b)
        .map((p) => `p.${p}`)
        .join(', ')}`,
  );
});

const webSources = computed(() => {
  const byUrl = new Map<string, string>();
  for (const source of props.used?.sources ?? []) {
    if (source.url) byUrl.set(source.url, source.material);
  }
  return webLinks([...byUrl].map(([url, title]) => ({ url, title })));
});

const topicLabel = (t: { name: string; count: number }) =>
  t.count > 1 ? `${t.name} (${t.count}x)` : t.name;
</script>

<style scoped>
.materials-badge {
  font-size: 0.8rem;
  line-height: 1.4;
  padding: 0.4rem 0.6rem;
  margin-bottom: 0.75rem;
  border-left: 4px solid #8b5cf6;
  background: #f5f3ff;
  border-radius: 4px;
}
.materials-links {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  margin-left: 0.2rem;
}
.materials-links a {
  color: inherit;
  text-decoration: underline;
  text-underline-offset: 0.15em;
}
</style>
