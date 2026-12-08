<template>
  <section class="research-panel" data-testid="research-panel">
    <div class="research-head">
      <strong class="research-title" :title="title ?? '🌐 Melhor método (pesquisa na web)'">{{
        title ?? '🌐 Melhor método (pesquisa na web)'
      }}</strong>
      <div class="research-actions">
        <v-btn
          size="x-small"
          variant="text"
          data-testid="research-toggle"
          :aria-expanded="open"
          @click="open = !open"
        >
          {{ open ? 'Ocultar' : 'Mostrar' }}
        </v-btn>
        <v-btn
          size="x-small"
          variant="tonal"
          data-testid="research-run"
          :loading="researching"
          :disabled="researching || disabled"
          @click="emit('run')"
        >
          {{ research ? 'Pesquisar de novo' : 'Pesquisar' }}
        </v-btn>
      </div>
    </div>
    <p v-if="open && !research && !researching && !error" class="research-note">
      {{
        hint ??
        'Opcional. A IA busca como especialistas recomendam alcançar esse objetivo e usa isso para montar os pacotes (1 pesquisa por dia por projeto).'
      }}
    </p>
    <p v-if="researching" class="research-note">Pesquisando na web... pode levar um minuto.</p>
    <p v-if="error" class="research-error" role="alert" data-testid="research-error">{{ error }}</p>

    <template v-if="research">
      <ResearchText
        v-if="open"
        :text="research.method"
        data-testid="research-text"
        class="research-body"
      />
      <ul v-if="open && links.length" class="research-sources">
        <li v-for="source in links" :key="source.url">
          <a :href="source.url" target="_blank" rel="noopener noreferrer">{{ source.title }}</a>
        </li>
      </ul>
      <p v-if="open && research.cached" class="research-note">
        Pesquisa feita há menos de 30 dias, reaproveitada.
      </p>
      <label class="research-use">
        <input
          type="checkbox"
          data-testid="research-use"
          :checked="modelValue"
          @change="emit('update:modelValue', ($event.target as HTMLInputElement).checked)"
        />
        {{ useLabel ?? 'Usar esta pesquisa ao gerar a WBS' }}
      </label>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import ResearchText from '~/features/projects/components/ResearchText.vue';
import { webLinks, type PlanResearchView } from '~/features/projects/composables/usePlanResearch';

const props = defineProps<{
  research: PlanResearchView | null;
  researching: boolean;
  error: string;
  modelValue: boolean;
  disabled?: boolean;
  /** Textos do painel; sem eles, valem os da pesquisa de método */
  title?: string;
  hint?: string;
  useLabel?: string;
  /** Começa recolhida (a WBS já está na tela e precisa do espaço) */
  startCollapsed?: boolean;
}>();
const emit = defineEmits<{ run: []; 'update:modelValue': [value: boolean] }>();

// Ocultar a pesquisa deixa mais espaço para os pacotes; uma pesquisa nova reabre sozinha
const open = ref(!props.startCollapsed);
watch(
  () => props.research,
  (value, old) => {
    if (value && value !== old) open.value = true;
  },
);

const links = computed(() => webLinks(props.research?.sources));
</script>

<style scoped>
/* min-width 0: o painel nunca fica mais largo que a página do livro */
.research-panel {
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
  margin-top: 0.5rem;
  padding: 0.4rem 0.6rem;
  border: 1px dashed rgba(var(--v-theme-on-surface), 0.35);
  border-radius: 8px;
}
.research-actions {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 0.15rem;
}
.research-title {
  /* largura 0 + crescer: o texto nunca empurra a página, só corta com reticências */
  flex: 1 1 0;
  width: 0;
  min-width: 4rem;
  overflow: hidden;
  font-size: 0.8rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.research-head {
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}
.research-note {
  margin: 0.3rem 0 0;
  font-size: 0.8rem;
  line-height: 1.45;
}
.research-body {
  margin-top: 0.6rem;
}
.research-error {
  margin: 0.5rem 0 0;
  font-size: 0.85rem;
  color: rgb(var(--v-theme-error));
}
.research-sources {
  margin: 0.5rem 0 0;
  padding-left: 1.1rem;
  font-size: 0.8rem;
}
.research-use {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  margin-top: 0.3rem;
  font-size: 0.8rem;
}
</style>
