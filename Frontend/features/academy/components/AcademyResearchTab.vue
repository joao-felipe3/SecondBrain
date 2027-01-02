<template>
  <div class="academy-tab-stack">
    <section class="academy-section" aria-labelledby="curation-heading">
      <div class="academy-section-head">
        <div>
          <h3 id="curation-heading">Curadoria sem fricção por módulo</h3>
          <p class="academy-section-sub">
            Busca econômica com fontes verificadas (documentações, artigos gratuitos e vídeos) ou links
            adicionados por você.
          </p>
        </div>

        <div class="academy-inline-row">
          <select
            v-if="track.modules.length"
            class="academy-status-select"
            aria-label="Módulo para curadoria"
            :value="selectedModule?.id ?? ''"
            @change="$emit('select-module', ($event.target as HTMLSelectElement).value)"
          >
            <option v-for="(mod, idx) in track.modules" :key="mod.id" :value="mod.id">
              {{ idx + 1 }}. {{ mod.title }}
            </option>
          </select>

          <button
            v-if="selectedModule"
            type="button"
            class="academy-btn primary"
            :disabled="curating || saving || !webAllowed"
            @click="$emit('curate', selectedModule.id)"
          >
            {{ curating ? 'Pesquisando fontes…' : '🌐 Curar links gratuitos' }}
          </button>

          <button
            v-if="selectedModule"
            type="button"
            class="academy-btn"
            @click="showAddLink = !showAddLink"
          >
            {{ showAddLink ? 'Fechar' : '+ Link manual' }}
          </button>
        </div>
      </div>

      <p v-if="!webAllowed" class="academy-notice">
        A pesquisa web está desligada para esta trilha (privacidade padrão).
        <button type="button" class="academy-inline-link" @click="$emit('open-settings')">
          Ativar em Tutor e privacidade
        </button>
      </p>

      <p v-if="curationGuide" class="academy-notice" role="status">
        {{ curationGuide }}
      </p>

      <form
        v-if="showAddLink && selectedModule"
        class="academy-inline-form"
        @submit.prevent="submitLink"
      >
        <input
          v-model="manual.title"
          type="text"
          required
          maxlength="160"
          placeholder="Título do material (ex.: MDN — Guia de Closures)"
        />
        <input v-model="manual.url" type="url" required maxlength="1000" placeholder="https://..." />
        <div class="academy-inline-row">
          <select v-model="manual.kind" aria-label="Tipo de material">
            <option v-for="(label, key) in RESOURCE_KIND_LABELS" :key="key" :value="key">
              {{ label }}
            </option>
          </select>
          <input
            v-model="manual.note"
            type="text"
            maxlength="280"
            placeholder="Nota rápida (opcional)"
            class="academy-grow"
          />
          <button
            type="submit"
            class="academy-btn primary"
            :disabled="saving || !manual.title.trim() || !manual.url.trim()"
          >
            Salvar link
          </button>
        </div>
      </form>

      <p v-if="!selectedModule" class="academy-empty-inline">
        Crie ou gere pelo menos um módulo no Roadmap para começar a curar materiais.
      </p>

      <p v-else-if="!selectedModule.resources.length" class="academy-empty-inline">
        Nenhum material salvo em <strong>{{ selectedModule.title }}</strong> ainda. Clique em
        <strong>Curar links gratuitos</strong> ou adicione um link manualmente.
      </p>

      <ul v-else class="academy-resource-list">
        <li v-for="res in selectedModule.resources" :key="res.id" class="academy-resource-card">
          <div class="academy-resource-copy">
            <div class="academy-badges">
              <span class="academy-kind-tag">{{ RESOURCE_KIND_LABELS[res.kind] }}</span>
              <span class="academy-badge">
                {{ res.source === 'manual' ? 'Manual' : 'Curadoria web' }}
              </span>
            </div>
            <a :href="res.url" target="_blank" rel="noopener noreferrer" class="academy-resource-link">
              {{ res.title }} ↗
            </a>
            <p v-if="res.note" class="academy-module-summary">{{ res.note }}</p>
          </div>
          <button
            type="button"
            class="academy-icon-btn danger"
            aria-label="Remover material"
            :disabled="saving"
            @click="$emit('remove-resource', selectedModule.id, res.id)"
          >
            ✕
          </button>
        </li>
      </ul>
    </section>

    <section
      v-if="trackProject?.materials.length"
      class="academy-section"
      aria-labelledby="project-materials"
    >
      <div class="academy-section-head">
        <div>
          <h3 id="project-materials">Materiais do projeto</h3>
          <p class="academy-section-sub">
            Guardados em {{ trackProject.project.name }}. Entram aqui sozinhos e se editam no projeto.
          </p>
        </div>
      </div>
      <ul class="academy-resource-list">
        <li v-for="item in trackProject.materials" :key="item.id" class="academy-resource-card">
          <a
            v-if="item.url"
            :href="item.url"
            target="_blank"
            rel="noopener noreferrer"
            class="academy-resource-link"
          >
            {{ item.name }} ↗
          </a>
          <span v-else>{{ item.name }}</span>
        </li>
      </ul>
    </section>

    <section class="academy-section academy-deep-box" aria-labelledby="deep-research-heading">
      <div class="academy-section-head">
        <div>
          <h3 id="deep-research-heading">Pesquisa Profunda Autônoma (Deep Research)</h3>
          <p class="academy-section-sub">
            Dossiê aprofundado em segundo plano via Google Interactions API, com citações verificadas. Só
            roda quando você autorizar explicitamente.
          </p>
        </div>

        <div class="academy-inline-row">
          <button
            v-if="track.deepResearch?.status === 'running'"
            type="button"
            class="academy-btn"
            :disabled="researching"
            @click="$emit('refresh-track')"
          >
            ↻ Atualizar status
          </button>
          <button
            v-if="track.deepResearch?.status === 'running'"
            type="button"
            class="academy-btn"
            :disabled="researching"
            @click="$emit('resume-deep')"
          >
            Retomar acompanhamento
          </button>
          <button
            v-else
            type="button"
            class="academy-btn primary"
            :disabled="researching || !webAllowed || !deepResearchStatus?.available"
            @click="$emit('start-deep')"
          >
            {{ researching ? 'Iniciando…' : '🔬 Iniciar Pesquisa Profunda' }}
          </button>
        </div>
      </div>

      <div v-if="deepResearchStatus" class="academy-cost-strip">
        <span>
          Reserva estimada: <strong>{{ formatUsd(deepResearchStatus.estimatedUsd) }}</strong>
        </span>
        <span>
          Saldo diário de IA: <strong>{{ formatUsd(deepResearchStatus.remainingUsd) }}</strong>
        </span>
        <span v-if="deepResearchStatus.reason" class="academy-cost-warn">
          {{ deepResearchStatus.reason }}
        </span>
      </div>

      <p v-if="track.deepResearch?.status === 'running'" class="academy-notice" role="status">
        Pesquisa Profunda em andamento no servidor (pode levar alguns minutos). Você pode continuar
        estudando e clicar em <strong>Atualizar status</strong> depois.
      </p>

      <p v-else-if="track.deepResearch?.status === 'failed'" class="academy-alert" role="alert">
        {{ track.deepResearch.error || 'A Pesquisa Profunda falhou.' }}
      </p>

      <div v-else-if="track.deepResearch?.status === 'completed'" class="academy-deep-report">
        <div class="academy-report-body">{{ track.deepResearch.report }}</div>
        <div v-if="track.deepResearch.sources.length" class="academy-sources-block">
          <h4>Fontes citadas ({{ track.deepResearch.sources.length }})</h4>
          <ul class="academy-source-links">
            <li v-for="src in track.deepResearch.sources" :key="src.url">
              <a :href="src.url" target="_blank" rel="noopener noreferrer"> {{ src.title }} ↗ </a>
              <small>· {{ src.mentions }}x</small>
            </li>
          </ul>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  RESOURCE_KIND_LABELS,
  formatUsd,
  type AddStudyResourcePayload,
  type DeepResearchStatus,
  type StudyModule,
  type StudyTrack,
  type TrackProject,
} from '../academy.types';
import { useLinkDraft, webAllowedIn } from '../composables/useAcademyDrafts';

const props = defineProps<{
  track: StudyTrack;
  selectedModule: StudyModule | null;
  deepResearchStatus: DeepResearchStatus | null;
  curationGuide: string | null;
  curating: boolean;
  researching: boolean;
  saving: boolean;
  trackProject?: TrackProject | null;
}>();

const emit = defineEmits<{
  'select-module': [moduleId: string];
  curate: [moduleId: string];
  'add-resource': [moduleId: string, payload: AddStudyResourcePayload];
  'remove-resource': [moduleId: string, resourceId: string];
  'start-deep': [];
  'resume-deep': [];
  'refresh-track': [];
  'open-settings': [];
}>();

const webAllowed = computed(() => webAllowedIn(props.track));
const showAddLink = ref(false);
const { draft: manual, take } = useLinkDraft();

function submitLink() {
  if (!props.selectedModule) return;
  const payload = take();
  if (!payload) return;
  emit('add-resource', props.selectedModule.id, payload);
  showAddLink.value = false;
}
</script>
