<template>
  <div class="academy-tab-stack academy-road">
    <p v-if="planNotice" class="academy-notice" role="status">
      {{ planNotice }}
    </p>

    <section class="academy-section" aria-labelledby="prereq-heading">
      <div class="academy-section-head">
        <div>
          <h3 id="prereq-heading">Pré-requisitos e aquecimento</h3>
          <p class="academy-section-sub">
            Marque o que você já domina ou peça um módulo curto de aquecimento antes da etapa principal.
          </p>
        </div>
        <span v-if="track.summary.needsWarmupCount > 0" class="academy-count-pill">
          {{ track.summary.needsWarmupCount }} com aquecimento
        </span>
      </div>

      <p v-if="!track.prerequisites.length" class="academy-empty-inline">
        Nenhum pré-requisito mapeado ainda. Clique em <strong>Gerar roadmap</strong> para diagnosticar a
        base recomendada.
      </p>

      <ul v-else class="academy-prereq-list">
        <li
          v-for="pre in track.prerequisites"
          :key="pre.id"
          class="academy-prereq-item"
          :class="`is-${pre.status}`"
        >
          <div class="academy-prereq-copy">
            <strong>{{ pre.topic }}</strong>
            <p v-if="pre.reason">{{ pre.reason }}</p>
          </div>
          <div class="academy-prereq-controls" role="group" :aria-label="`Status de ${pre.topic}`">
            <button
              v-for="statusKey in PREREQ_KEYS"
              :key="statusKey"
              type="button"
              class="academy-chip"
              :class="{ 'is-active': pre.status === statusKey }"
              :disabled="saving"
              @click="$emit('update-prereq', pre.id, statusKey)"
            >
              {{ PREREQUISITE_STATUS_LABELS[statusKey] }}
            </button>
          </div>
        </li>
      </ul>
    </section>

    <section class="academy-section" aria-labelledby="roadmap-heading">
      <div class="academy-section-head">
        <div>
          <h3 id="roadmap-heading">Roadmap sequencial</h3>
          <p class="academy-section-sub">
            Origem:
            <strong>
              {{
                track.roadmapSource === 'ai'
                  ? 'Tutor de IA'
                  : track.roadmapSource === 'rule'
                    ? 'Planejador local'
                    : 'Manual'
              }}
            </strong>
            · Total estimado: {{ formatStudyDuration(track.summary.totalEstimatedMinutes) }}
          </p>
        </div>
        <button type="button" class="academy-btn" @click="showAddForm = !showAddForm">
          {{ showAddForm ? 'Fechar formulário' : '+ Novo módulo' }}
        </button>
      </div>

      <p v-if="trackProject" class="academy-notice">
        <AcademyProjectLine :info="trackProject" />
      </p>

      <form v-if="showAddForm" class="academy-inline-form" @submit.prevent="submitModule">
        <input
          v-model="newMod.title"
          type="text"
          required
          maxlength="160"
          placeholder="Título do módulo (ex.: Ler capítulo 1 e mapear argumentos)"
        />
        <div class="academy-inline-row">
          <select v-model="newMod.kind" aria-label="Tipo do módulo">
            <option value="warmup">Aquecimento</option>
            <option value="core">Base</option>
            <option value="practice">Prática</option>
          </select>
          <input
            v-model.number="newMod.estimatedMinutes"
            type="number"
            min="15"
            max="360"
            aria-label="Tempo estimado em minutos"
          />
          <span class="academy-inline-unit">min</span>
          <button type="submit" class="academy-btn primary" :disabled="saving || !newMod.title.trim()">
            Adicionar
          </button>
        </div>
        <input
          v-model="newMod.summary"
          type="text"
          maxlength="400"
          placeholder="Resumo curto do foco deste módulo (opcional)"
        />
      </form>

      <p v-if="!track.modules.length" class="academy-empty-inline">
        Seu roadmap ainda está vazio. Gere automaticamente acima ou adicione o primeiro módulo
        manualmente.
      </p>

      <ol v-else class="academy-module-list">
        <li
          v-for="(mod, idx) in track.modules"
          :key="mod.id"
          class="academy-module-card"
          :class="[`is-${mod.status}`, `kind-${mod.kind}`]"
        >
          <div class="academy-module-top">
            <button
              type="button"
              class="academy-module-heading"
              :aria-expanded="openId === mod.id"
              @click="openId = openId === mod.id ? '' : mod.id"
            >
              <span class="academy-step-num">{{ idx + 1 }}</span>
              <span class="academy-kind-tag" :class="`kind-${mod.kind}`">
                {{ MODULE_KIND_LABELS[mod.kind] }}
              </span>
              <strong>{{ mod.title }}</strong>
              <span class="academy-duration">{{ formatStudyDuration(mod.estimatedMinutes) }}</span>
              <span class="academy-caret" aria-hidden="true">{{ openId === mod.id ? '▴' : '▾' }}</span>
            </button>
          </div>

          <div v-show="openId === mod.id" class="academy-module-open">
            <p v-if="mod.summary" class="academy-module-summary">{{ mod.summary }}</p>
            <p v-if="mod.link" class="academy-module-summary is-linked">
              {{ linkText(mod, trackProject) }}
            </p>

            <ul v-if="mod.objectives.length" class="academy-objectives">
              <li v-for="obj in mod.objectives" :key="obj">{{ obj }}</li>
            </ul>

            <LinkedNotes v-if="openId === mod.id" kind="module" :id="mod.id" />

            <div class="academy-module-meta">
              <button
                type="button"
                class="academy-chip is-focus-entry"
                @click="$emit('focus-module', mod.id)"
              >
                Modo Estudo
              </button>
              <button type="button" class="academy-chip" @click="$emit('study-module', mod.id)">
                Estudar →
              </button>
              <select
                class="academy-status-select"
                :aria-label="`Status do módulo ${mod.title}`"
                :value="mod.status"
                :disabled="saving"
                @change="
                  $emit(
                    'update-module',
                    mod.id,
                    ($event.target as HTMLSelectElement).value as StudyModuleStatus,
                  )
                "
              >
                <option value="pending">{{ MODULE_STATUS_LABELS.pending }}</option>
                <option value="in_progress">{{ MODULE_STATUS_LABELS.in_progress }}</option>
                <option value="completed">{{ MODULE_STATUS_LABELS.completed }}</option>
              </select>
              <button
                type="button"
                class="academy-icon-btn"
                title="Mover para cima"
                aria-label="Mover módulo para cima"
                :disabled="saving || idx === 0"
                @click="moveModule(idx, -1)"
              >
                ↑
              </button>
              <button
                type="button"
                class="academy-icon-btn"
                title="Mover para baixo"
                aria-label="Mover módulo para baixo"
                :disabled="saving || idx === track.modules.length - 1"
                @click="moveModule(idx, 1)"
              >
                ↓
              </button>
              <button
                type="button"
                class="academy-icon-btn danger"
                title="Remover módulo"
                aria-label="Remover módulo"
                :disabled="saving"
                @click="$emit('remove-module', mod.id)"
              >
                ✕
              </button>
            </div>
          </div>
        </li>
      </ol>
      <LinkedNotes kind="track" :id="track.id" />
    </section>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import LinkedNotes from '~/features/notes/components/LinkedNotes.vue';
import {
  MODULE_KIND_LABELS,
  MODULE_STATUS_LABELS,
  PREREQUISITE_STATUS_LABELS,
  formatStudyDuration,
  linkText,
  type AddStudyModulePayload,
  type PrerequisiteStatus,
  type StudyModuleStatus,
  type StudyTrack,
  type TrackProject,
} from '../academy.types';
import { movedModuleIds, useModuleDraft } from '../composables/useAcademyDrafts';
import AcademyProjectLine from './AcademyProjectLine.vue';

const PREREQ_KEYS: readonly PrerequisiteStatus[] = ['needs-warmup', 'known', 'skipped'];

const props = defineProps<{
  track: StudyTrack;
  saving: boolean;
  planNotice: string | null;
  trackProject?: TrackProject | null;
  /** o módulo que já começa aberto; vazio, o de agora */
  firstOpenId?: string;
}>();

const emit = defineEmits<{
  'add-module': [payload: AddStudyModulePayload];
  'update-module': [moduleId: string, status: StudyModuleStatus];
  'remove-module': [moduleId: string];
  'reorder-modules': [moduleIds: string[]];
  'update-prereq': [prerequisiteId: string, status: PrerequisiteStatus];
  'study-module': [moduleId: string];
  'focus-module': [moduleId: string];
}>();

const showAddForm = ref(false);
/** Um módulo aberto por vez; começa no que está em andamento. */
const openId = ref(
  (props.firstOpenId ||
    (
      props.track.modules.find((mod) => mod.status === 'in_progress') ??
      props.track.modules.find((mod) => mod.status !== 'completed')
    )?.id) ??
    '',
);
const { draft: newMod, take } = useModuleDraft();

function submitModule() {
  const payload = take();
  if (!payload) return;
  emit('add-module', payload);
  showAddForm.value = false;
}

function moveModule(index: number, delta: -1 | 1) {
  const ids = movedModuleIds(props.track.modules, index, delta);
  if (ids) emit('reorder-modules', ids);
}
</script>
