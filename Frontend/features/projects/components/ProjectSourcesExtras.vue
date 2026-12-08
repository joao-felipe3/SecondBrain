<template>
  <!-- Fontes da web com citação e perguntas aos materiais enviados -->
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

  <section class="sources-block" data-testid="material-ask">
    <h4 class="sources-title">💬 Perguntar aos materiais</h4>
    <form class="ask-form" @submit.prevent="sources.ask()">
      <input
        v-model="sources.question.value"
        class="ask-input"
        type="text"
        maxlength="500"
        placeholder="Ex.: o que mais cai nas provas sobre busca?"
        aria-label="Pergunta sobre os materiais"
        data-testid="ask-input"
      />
      <button type="submit" class="sources-btn" :disabled="!sources.canAsk.value" data-testid="ask-send">
        {{ sources.asking.value ? 'Lendo…' : 'Perguntar' }}
      </button>
    </form>
    <p class="sources-hint">
      Responde só com o que está nos seus arquivos. Cada pergunta é uma chamada de IA (até 20 por dia).
    </p>
    <p v-if="sources.askError.value" class="sources-error" data-testid="ask-error">
      {{ sources.askError.value }}
    </p>
    <article
      v-for="(item, i) in sources.answers.value"
      :key="i"
      class="sources-card"
      data-testid="ask-answer"
    >
      <strong>{{ item.question }}</strong>
      <ResearchText :text="item.answer" />
      <p v-if="item.sources.length" class="sources-cite">
        Fontes:
        <span v-for="(s, j) in item.sources" :key="j">{{ s.material }}, p.{{ s.page }}</span>
      </p>
    </article>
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
.sources-cite {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  margin: 0.4rem 0 0;
  font-size: 0.76rem;
}
.sources-cite span {
  padding: 0 0.4rem;
  border-radius: 4px;
  background: rgba(90, 52, 22, 0.14);
}
.ask-form {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.ask-input {
  flex: 1;
  min-width: 12rem;
  padding: 0.35rem 0.6rem;
  border: 1px solid rgba(90, 52, 22, 0.4);
  border-radius: 6px;
  background: #fff;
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
