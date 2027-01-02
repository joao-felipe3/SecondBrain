<!-- O roteiro no celular: o caminho dos módulos, com um aberto por vez, e o que a pessoa já sabe antes de começar. -->
<template>
  <PhoneAcademyPage title="Roteiro" :sub="sub" art="map" @close="$emit('close')">
    <PhoneAcademySeg v-model="view" label="Partes do roteiro" :options="views" />

    <p v-if="planNotice" class="lf-notice" role="status">{{ planNotice }}</p>

    <template v-if="view === 'modules'">
      <p v-if="trackProject" class="lf-notice"><AcademyProjectLine :info="trackProject" /></p>
      <div v-if="!track.modules.length" class="lf-blank">
        <PhoneAcademyMedal name="map" />
        <p>
          <strong>O caminho está em branco</strong>
          O tutor monta os módulos a partir da sua meta, ou você cria um por um.
        </p>
      </div>

      <ol v-else ref="road" class="road">
        <li
          v-for="(mod, index) in track.modules"
          :key="mod.id"
          :class="{
            'is-done': mod.status === 'completed',
            'is-now': index === current,
            'is-open': openId === mod.id,
          }"
        >
          <div class="road-card">
            <button
              type="button"
              class="road-head"
              :aria-expanded="openId === mod.id"
              @click="toggle(mod.id)"
            >
              <span class="road-num">{{ mod.status === 'completed' ? '✓' : index + 1 }}</span>
              <span class="road-name">
                <strong>{{ mod.title }}</strong>
                <small v-if="openId === mod.id">
                  {{ MODULE_KIND_LABELS[mod.kind] }} · {{ formatStudyDuration(mod.estimatedMinutes) }}
                </small>
              </span>
              <span v-if="openId !== mod.id" class="road-time">
                {{ formatStudyDuration(mod.estimatedMinutes) }}
                <i v-if="mod.kind !== 'core'">{{ MODULE_KIND_LABELS[mod.kind] }}</i>
              </span>
              <span class="road-caret" aria-hidden="true">{{ openId === mod.id ? '▴' : '▾' }}</span>
            </button>

            <div v-if="openId === mod.id" class="road-open">
              <p v-if="mod.summary" class="lf-small">{{ mod.summary }}</p>
              <p v-if="mod.link" class="lf-small">{{ linkText(mod, trackProject) }}</p>
              <ul v-if="mod.objectives.length" class="lf-points">
                <li v-for="objective in mod.objectives" :key="objective">{{ objective }}</li>
              </ul>
              <LinkedNotes kind="module" :id="mod.id" />
              <PhoneAcademySeg
                :model-value="mod.status"
                :label="`Situação de ${mod.title}`"
                :options="STATUSES"
                :disabled="saving"
                @update:model-value="$emit('update-module', mod.id, $event)"
              />
              <div class="lf-row">
                <button type="button" class="lf-go" @click="$emit('focus-module', mod.id)">
                  <Play :size="15" fill="currentColor" aria-hidden="true" />Estudar
                </button>
                <button type="button" class="lf-plain" @click="$emit('study-module', mod.id)">
                  Resumo
                </button>
                <button
                  type="button"
                  class="lf-plain road-more"
                  aria-label="Mover ou remover"
                  :aria-expanded="moreOpen"
                  @click="moreOpen = !moreOpen"
                >
                  ⋯
                </button>
              </div>
              <div v-if="moreOpen" class="lf-row">
                <button
                  type="button"
                  class="lf-plain is-wide"
                  aria-label="Mover módulo para cima"
                  :disabled="saving || index === 0"
                  @click="move(index, -1)"
                >
                  ↑ Subir
                </button>
                <button
                  type="button"
                  class="lf-plain is-wide"
                  aria-label="Mover módulo para baixo"
                  :disabled="saving || index === track.modules.length - 1"
                  @click="move(index, 1)"
                >
                  ↓ Descer
                </button>
                <button
                  type="button"
                  class="lf-plain is-wide is-danger"
                  :disabled="saving"
                  @click="removeModule(mod)"
                >
                  Remover
                </button>
              </div>
            </div>
          </div>
        </li>
      </ol>
      <p v-if="track.modules.length" class="lf-small lf-center">{{ origin }}</p>
      <LinkedNotes kind="track" :id="track.id" />
    </template>

    <template v-else>
      <p class="lf-text">
        O que esta trilha espera que você saiba. Onde faltar base, o roteiro ganha um aquecimento.
      </p>
      <div v-if="!track.prerequisites.length" class="lf-blank">
        <PhoneAcademyMedal name="owl" />
        <p>
          <strong>Nada listado ainda</strong>
          Ao montar o roteiro, o tutor diz qual base a trilha pede.
        </p>
      </div>
      <ul v-else class="prereqs">
        <li v-for="pre in track.prerequisites" :key="pre.id">
          <strong>{{ pre.topic }}</strong>
          <p v-if="pre.reason" class="lf-small">{{ pre.reason }}</p>
          <PhoneAcademySeg
            :model-value="pre.status"
            :label="`O que você sabe de ${pre.topic}`"
            :options="PREREQS"
            :disabled="saving"
            @update:model-value="$emit('update-prereq', pre.id, $event)"
          />
        </li>
      </ul>
    </template>

    <template #foot>
      <div class="lf-row">
        <button
          v-if="view === 'known' || !track.modules.length"
          type="button"
          :class="track.modules.length ? 'lf-plain is-wide' : 'lf-go'"
          :disabled="planning || saving"
          @click="$emit('plan')"
        >
          {{
            planning
              ? 'Montando o roteiro…'
              : track.modules.length
                ? 'Replanejar com estas respostas'
                : 'Gerar roteiro'
          }}
        </button>
        <button v-if="view === 'modules'" type="button" class="lf-plain is-wide" @click="adding = true">
          + Novo módulo
        </button>
      </div>
    </template>

    <PhoneAcademyBottom v-if="adding" title="Novo módulo" close-text="Cancelar" @close="adding = false">
      <form class="new-module" @submit.prevent="addModule">
        <label class="lf-field">
          Título
          <input
            v-model="draft.title"
            class="lf-input"
            type="text"
            required
            maxlength="160"
            placeholder="Ler o capítulo 1 e separar os argumentos"
          />
        </label>
        <label class="lf-field">
          Foco do módulo (opcional)
          <input v-model="draft.summary" class="lf-input" type="text" maxlength="400" />
        </label>
        <PhoneAcademySeg v-model="draft.kind" label="Tipo do módulo" :options="KINDS" />
        <PhoneAcademyCount
          v-model="draft.estimatedMinutes"
          label="Tempo estimado"
          unit=" min"
          :min="MODULE_MINUTES.min"
          :max="MODULE_MINUTES.max"
          :step="15"
        />
        <button type="submit" class="lf-go" :disabled="saving || !draft.title.trim()">
          Adicionar ao roteiro
        </button>
      </form>
    </PhoneAcademyBottom>
  </PhoneAcademyPage>
</template>

<script setup lang="ts">
import { Play } from 'lucide-vue-next';
import { computed, nextTick, onMounted, ref } from 'vue';
import { askConfirm } from '~/composables/ui/useConfirm';
import LinkedNotes from '~/features/notes/components/LinkedNotes.vue';
import {
  MODULE_KIND_LABELS,
  MODULE_STATUS_LABELS,
  PREREQUISITE_STATUS_LABELS,
  currentModuleIndex,
  formatStudyDuration,
  linkText,
  type AddStudyModulePayload,
  type PrerequisiteStatus,
  type StudyModule,
  type StudyModuleStatus,
  type StudyTrack,
  type TrackProject,
} from '../academy.types';
import { MODULE_MINUTES, movedModuleIds, useModuleDraft } from '../composables/useAcademyDrafts';
import AcademyProjectLine from './AcademyProjectLine.vue';
import PhoneAcademyBottom from './PhoneAcademyBottom.vue';
import PhoneAcademyCount from './PhoneAcademyCount.vue';
import PhoneAcademyMedal from './PhoneAcademyMedal.vue';
import PhoneAcademyPage from './PhoneAcademyPage.vue';
import PhoneAcademySeg from './PhoneAcademySeg.vue';

const props = defineProps<{
  track: StudyTrack;
  saving: boolean;
  planning: boolean;
  planNotice: string | null;
  /** o módulo que já começa aberto; vazio, o de agora */
  firstOpenId: string;
  trackProject?: TrackProject | null;
}>();
const emit = defineEmits<{
  close: [];
  plan: [];
  'add-module': [payload: AddStudyModulePayload];
  'update-module': [moduleId: string, status: StudyModuleStatus];
  'remove-module': [moduleId: string];
  'reorder-modules': [moduleIds: string[]];
  'update-prereq': [prerequisiteId: string, status: PrerequisiteStatus];
  'study-module': [moduleId: string];
  'focus-module': [moduleId: string];
}>();

const choices = <T extends string>(labels: Record<T, string>, ids: T[]) =>
  ids.map((id) => ({ id, label: labels[id] }));
const STATUSES = choices(MODULE_STATUS_LABELS, ['pending', 'in_progress', 'completed']);
const PREREQS = choices(PREREQUISITE_STATUS_LABELS, ['needs-warmup', 'known', 'skipped']);
const KINDS = choices(MODULE_KIND_LABELS, ['warmup', 'core', 'practice']);

const view = ref<'modules' | 'known'>('modules');
const views = computed(() => [
  { id: 'modules' as const, label: 'Módulos', count: props.track.modules.length },
  { id: 'known' as const, label: 'O que já sei', count: props.track.prerequisites.length },
]);

const current = computed(() => currentModuleIndex(props.track.modules));
const sub = computed(() => {
  const { completedModules, totalModules, remainingMinutes } = props.track.summary;
  if (!totalModules) return props.track.title;
  const done = `${completedModules} de ${totalModules} ${totalModules === 1 ? 'módulo' : 'módulos'}`;
  return remainingMinutes ? `${done} · restam ${formatStudyDuration(remainingMinutes)}` : done;
});
const origin = computed(() => {
  const by = {
    ai: 'Montado pelo tutor, com IA',
    rule: 'Montado no modo local',
    manual: 'Montado à mão',
  };
  const total = formatStudyDuration(props.track.summary.totalEstimatedMinutes);
  return `${by[props.track.roadmapSource]} · ${total} no total`;
});

/** um módulo aberto por vez */
const openId = ref(props.firstOpenId || props.track.modules[current.value]?.id || '');
const moreOpen = ref(false);
function toggle(moduleId: string) {
  openId.value = openId.value === moduleId ? '' : moduleId;
  moreOpen.value = false;
}

// num roteiro comprido o módulo de agora pode ficar abaixo da dobra
const road = ref<HTMLElement | null>(null);
onMounted(async () => {
  await nextTick();
  road.value?.querySelector('.is-open')?.scrollIntoView?.({ block: 'nearest' });
});

function move(index: number, delta: -1 | 1) {
  const ids = movedModuleIds(props.track.modules, index, delta);
  if (ids) emit('reorder-modules', ids);
}

async function removeModule(mod: StudyModule) {
  const ok = await askConfirm({
    title: 'Remover o módulo?',
    message: `"${mod.title}" sai do roteiro com os links, os resumos e as notas dele. Não dá para desfazer.${
      mod.link ? ' O que está no projeto continua lá.' : ''
    }`,
    confirmText: 'Remover',
    danger: true,
  });
  if (ok) emit('remove-module', mod.id);
}

const adding = ref(false);
const { draft, take } = useModuleDraft();
function addModule() {
  const payload = take();
  if (!payload) return;
  emit('add-module', payload);
  adding.value = false;
}
</script>

<style scoped src="./PhoneAcademyRoadmap.css"></style>
