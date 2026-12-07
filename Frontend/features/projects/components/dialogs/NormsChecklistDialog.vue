<template>
  <v-dialog :model-value="modelValue" max-width="680" scrollable @update:model-value="close">
    <v-card v-if="modelValue" class="norms-card">
      <v-card-title class="norms-title">📋 Requisitos legais e documentos</v-card-title>
      <v-card-text class="norms-body">
        <div v-if="loading" class="norms-loading" data-testid="norms-loading">
          <v-progress-circular indeterminate color="#8a5a2b" />
          <p>{{ loadingText }}</p>
        </div>

        <template v-else-if="!result">
          <p class="norms-note">
            A IA pesquisa na web o que o seu objetivo costuma exigir (documentos, visto, órgãos, prazos
            de antecedência, custos) e propõe um checklist. Nada vira tarefa até você escolher os itens.
            Confirme cada regra na fonte oficial: leis e prazos mudam. (1 pesquisa por dia por projeto.)
          </p>
          <p v-if="message" class="norms-message" role="alert" data-testid="norms-error">
            {{ message }}
          </p>
        </template>

        <template v-else>
          <p v-if="!result.items.length" class="norms-note" data-testid="norms-empty">
            A pesquisa não encontrou exigências relevantes para este objetivo.
          </p>
          <ul v-else class="norms-items" data-testid="norms-items">
            <li v-for="(entry, i) in result.items" :key="i">
              <label>
                <input v-model="chosen[i]" type="checkbox" data-testid="norms-item" />
                <span>
                  <strong>{{ entry.item }}</strong>
                  <small v-if="entry.detail">{{ entry.detail }}</small>
                </span>
              </label>
            </li>
          </ul>

          <details class="norms-research">
            <summary>O que a pesquisa disse</summary>
            <ResearchText :text="result.method" />
            <ul v-if="links.length" class="norms-sources">
              <li v-for="source in links" :key="source.url">
                <a :href="source.url" target="_blank" rel="noopener noreferrer">{{ source.title }}</a>
              </li>
            </ul>
          </details>
          <p v-if="message" class="norms-message" role="alert" data-testid="norms-error">
            {{ message }}
          </p>
        </template>
      </v-card-text>

      <v-card-actions class="norms-actions">
        <v-spacer />
        <v-btn variant="text" @click="close">Fechar</v-btn>
        <v-btn
          v-if="!result"
          variant="flat"
          class="guild-btn guild-btn--gold"
          data-testid="norms-start"
          :disabled="loading"
          @click="search"
        >
          Pesquisar requisitos
        </v-btn>
        <v-btn
          v-else-if="result.items.length"
          variant="flat"
          class="guild-btn guild-btn--gold"
          data-testid="norms-create"
          :disabled="loading || picked.length === 0"
          @click="create"
        >
          Criar tarefa com {{ picked.length }} item(ns)
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useApi } from '~/composables/api';
import { notify } from '~/composables/ui/useNotice';
import ResearchText from '~/features/projects/components/ResearchText.vue';
import { webLinks, type PlanResearchView } from '~/features/projects/composables/usePlanResearch';
import { touchProjectData } from '~/features/projects/composables/useStudySession';

interface NormsResult extends PlanResearchView {
  items: { item: string; detail?: string }[];
}

const props = defineProps<{ projectId: string; modelValue: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [open: boolean] }>();

const result = ref<NormsResult | null>(null);
const chosen = ref<boolean[]>([]);
const loading = ref(false);
const loadingText = ref('');
const message = ref('');

const links = computed(() => webLinks(result.value?.sources));
const picked = computed(() =>
  (result.value?.items ?? []).filter((_, i) => chosen.value[i]).map((entry) => entry.item),
);

async function search() {
  message.value = '';
  loading.value = true;
  loadingText.value = 'Pesquisando na web os requisitos... pode levar um minuto.';
  try {
    const { data, error } = await useApi(
      `/projects/${props.projectId}/norms-research`,
    ).post<NormsResult>();
    if (error || !data) {
      message.value = error?.serverMessage ?? 'Não foi possível pesquisar os requisitos agora.';
      return;
    }
    result.value = { ...data, items: Array.isArray(data.items) ? data.items : [] };
    chosen.value = result.value.items.map(() => true);
  } finally {
    loading.value = false;
  }
}

async function create() {
  if (!picked.value.length) return;
  message.value = '';
  loading.value = true;
  loadingText.value = 'Criando a tarefa...';
  try {
    const { error } = await useApi(`/projects/${props.projectId}/norms-tasks`).post({
      items: picked.value,
    });
    if (error) {
      message.value = error.serverMessage ?? 'Não foi possível criar a tarefa agora.';
      return;
    }
    notify(`Tarefa criada com ${picked.value.length} item(ns) de checklist.`, 'success');
    touchProjectData();
    close();
  } finally {
    loading.value = false;
  }
}

function close() {
  emit('update:modelValue', false);
}

watch(
  () => props.modelValue,
  (open) => {
    if (open) message.value = '';
  },
  { immediate: true },
);
</script>

<style scoped>
.norms-card {
  background: hsl(38, 45%, 92%);
  color: #3d2814;
}
.norms-title {
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.1rem;
  color: #5a3416;
}
.norms-body {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.norms-loading {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.6rem;
  padding: 1rem 0;
}
.norms-note {
  margin: 0;
  font-size: 0.86rem;
  line-height: 1.45;
}
.norms-message {
  margin: 0;
  color: #9a2a1a;
  font-size: 0.85rem;
}
.norms-items,
.norms-sources {
  list-style: none;
  margin: 0;
  padding: 0;
}
.norms-items li {
  padding: 0.35rem 0;
  border-bottom: 1px dashed rgba(110, 70, 30, 0.25);
}
.norms-items label {
  display: flex;
  gap: 0.5rem;
  align-items: flex-start;
  cursor: pointer;
  font-family: system-ui, sans-serif;
  font-size: 0.86rem;
}
.norms-items small {
  display: block;
  color: #6b4f3a;
  font-size: 0.78rem;
}
.norms-research summary {
  cursor: pointer;
  font-size: 0.85rem;
  margin-bottom: 0.4rem;
}
.norms-sources {
  margin-top: 0.5rem;
  padding-left: 1.1rem;
  list-style: disc;
  font-size: 0.8rem;
}
</style>
