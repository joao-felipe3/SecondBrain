<!-- Os materiais de um módulo no celular: os links guardados, a busca na web e a Pesquisa profunda da trilha. -->
<template>
  <PhoneAcademyPage
    v-if="reading && deep"
    title="Pesquisa profunda"
    :sub="sourcesLabel"
    art="books"
    back-label="Voltar aos materiais"
    @close="reading = false"
  >
    <p class="lf-text report">{{ deep.report }}</p>
    <template v-if="deep.sources.length">
      <h3 class="lf-heading">Fontes citadas</h3>
      <ul class="lf-list">
        <li v-for="source in deep.sources" :key="source.url">
          <a class="lf-item" :href="source.url" target="_blank" rel="noopener noreferrer">
            <strong>{{ source.title }} ↗</strong>
            <span class="lf-small">{{ hostOf(source.url) }} · citada {{ source.mentions }}x</span>
          </a>
        </li>
      </ul>
    </template>
    <template #foot>
      <button type="button" class="lf-plain" :disabled="!canDig" @click="dig">
        {{ researching ? 'Iniciando…' : 'Pesquisar de novo' }}
      </button>
    </template>
  </PhoneAcademyPage>

  <PhoneAcademyPage v-else title="Materiais" :sub="sub" art="books" @close="$emit('close')">
    <div v-if="!selectedModule" class="lf-blank">
      <PhoneAcademyMedal name="books" />
      <p>
        <strong>A mesa está vazia</strong>
        Os materiais ficam em cada módulo. Monte o roteiro primeiro e volte aqui.
      </p>
    </div>

    <template v-else>
      <PhoneAcademyModuleStep
        :modules="track.modules"
        :selected-id="selectedModule.id"
        @select="$emit('select-module', $event)"
      />

      <p v-if="curationGuide" class="lf-notice" role="status">{{ curationGuide }}</p>
      <p v-if="!webAllowed" class="lf-notice">
        A busca na web está desligada nesta trilha.
        <button type="button" class="link" @click="$emit('open-settings')">
          Ligar em Tutor e privacidade
        </button>
      </p>

      <ul v-if="selectedModule.resources.length" class="lf-list">
        <li v-for="res in selectedModule.resources" :key="res.id">
          <span class="disc" :class="`is-${res.kind}`" aria-hidden="true">
            <component :is="KIND_ICONS[res.kind]" :size="20" />
          </span>
          <a class="lf-item" :href="res.url" target="_blank" rel="noopener noreferrer">
            <strong class="res-title">{{ res.title }}</strong>
            <span class="lf-small">{{ metaOf(res) }}</span>
            <span v-if="res.note" class="lf-small res-note">{{ res.note }}</span>
          </a>
          <button
            type="button"
            class="lf-icon"
            :aria-label="`Remover ${res.title}`"
            :disabled="saving"
            @click="removeResource(res)"
          >
            <X :size="17" />
          </button>
        </li>
      </ul>
      <div v-else class="lf-blank is-short">
        <PhoneAcademyMedal name="books" />
        <p>
          <strong>Nenhum material neste módulo</strong>
          {{
            webAllowed ? 'Busque na web ou guarde um link seu.' : 'Guarde aqui os links que você usa.'
          }}
        </p>
      </div>

      <div class="lf-row">
        <button
          v-if="webAllowed"
          type="button"
          class="lf-go"
          :disabled="curating || saving"
          @click="$emit('curate', selectedModule.id)"
        >
          <Globe :size="18" aria-hidden="true" />{{ curating ? 'Buscando…' : 'Buscar na web' }}
        </button>
        <button
          type="button"
          class="lf-plain"
          :class="{ 'is-wide': !webAllowed }"
          @click="adding = true"
        >
          + Link
        </button>
      </div>
    </template>

    <section v-if="trackProject?.materials.length" class="deep">
      <h3 class="lf-heading">Do projeto</h3>
      <ul class="lf-list">
        <li v-for="item in trackProject.materials" :key="item.id">
          <a v-if="item.url" class="lf-item" :href="item.url" target="_blank" rel="noopener noreferrer">
            <strong>{{ item.name }} ↗</strong>
          </a>
          <span v-else class="lf-item">
            <strong>{{ item.name }}</strong>
          </span>
        </li>
      </ul>
    </section>

    <section class="deep">
      <h3 class="lf-heading">Pesquisa profunda</h3>
      <div class="lf-box">
        <PhoneAcademyMedal name="globe" />
        <div>
          <strong>{{ deepText.title }}</strong>
          <p class="lf-small" :role="deep?.status === 'failed' ? 'alert' : undefined">
            {{ deepText.text }}
          </p>
        </div>
      </div>
      <div v-if="deep?.status === 'running'" class="lf-row">
        <button
          type="button"
          class="lf-plain is-wide"
          :disabled="researching"
          @click="$emit('refresh-track')"
        >
          Ver se acabou
        </button>
        <button
          type="button"
          class="lf-plain is-wide"
          :disabled="researching"
          @click="$emit('resume-deep')"
        >
          Retomar
        </button>
      </div>
      <button
        v-else-if="deep?.status === 'completed'"
        type="button"
        class="lf-plain"
        @click="reading = true"
      >
        Ler o dossiê
      </button>
      <button v-else type="button" class="lf-plain" :disabled="!canDig" @click="dig">
        {{ researching ? 'Iniciando…' : 'Iniciar pesquisa profunda' }}
      </button>
    </section>

    <PhoneAcademyBottom
      v-if="adding"
      title="Guardar um link"
      close-text="Cancelar"
      @close="adding = false"
    >
      <form class="new-link" @submit.prevent="addLink">
        <label class="lf-field">
          Endereço
          <input
            v-model="draft.url"
            class="lf-input"
            type="url"
            required
            maxlength="1000"
            placeholder="https://"
          />
        </label>
        <label class="lf-field">
          Título
          <input v-model="draft.title" class="lf-input" type="text" required maxlength="160" />
        </label>
        <label class="lf-field">
          Nota (opcional)
          <input v-model="draft.note" class="lf-input" type="text" maxlength="280" />
        </label>
        <PhoneAcademySeg v-model="draft.kind" label="Tipo de material" :options="KINDS" />
        <button
          type="submit"
          class="lf-go"
          :disabled="saving || !draft.title.trim() || !draft.url.trim()"
        >
          Guardar
        </button>
      </form>
    </PhoneAcademyBottom>
  </PhoneAcademyPage>
</template>

<script setup lang="ts">
import { BookOpen, FileText, Film, Globe, GraduationCap, Link2, X } from 'lucide-vue-next';
import { computed, ref, type Component } from 'vue';
import { askConfirm } from '~/composables/ui/useConfirm';
import {
  RESOURCE_KIND_LABELS,
  formatUsd,
  type AddStudyResourcePayload,
  type DeepResearchStatus,
  type StudyModule,
  type StudyResource,
  type StudyResourceKind,
  type StudyTrack,
  type TrackProject,
} from '../academy.types';
import { useLinkDraft, webAllowedIn } from '../composables/useAcademyDrafts';
import PhoneAcademyBottom from './PhoneAcademyBottom.vue';
import PhoneAcademyMedal from './PhoneAcademyMedal.vue';
import PhoneAcademyModuleStep from './PhoneAcademyModuleStep.vue';
import PhoneAcademyPage from './PhoneAcademyPage.vue';
import PhoneAcademySeg from './PhoneAcademySeg.vue';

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
  close: [];
  'select-module': [moduleId: string];
  curate: [moduleId: string];
  'add-resource': [moduleId: string, payload: AddStudyResourcePayload];
  'remove-resource': [moduleId: string, resourceId: string];
  'start-deep': [];
  'resume-deep': [];
  'refresh-track': [];
  'open-settings': [];
}>();

const KIND_ICONS: Record<StudyResourceKind, Component> = {
  article: FileText,
  docs: BookOpen,
  video: Film,
  course: GraduationCap,
  other: Link2,
};
const KINDS = (Object.keys(RESOURCE_KIND_LABELS) as StudyResourceKind[]).map((id) => ({
  id,
  label: RESOURCE_KIND_LABELS[id],
}));
const SOURCES = {
  manual: 'link seu',
  curation: 'da busca na web',
  'deep-research': 'da pesquisa profunda',
};

const webAllowed = computed(() => webAllowedIn(props.track));
const sub = computed(() => {
  const count = props.track.summary.resourcesCount;
  return count ? `${count} ${count === 1 ? 'link' : 'links'} na trilha` : props.track.title;
});

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}
const metaOf = (res: StudyResource) =>
  `${RESOURCE_KIND_LABELS[res.kind]} · ${hostOf(res.url)} · ${SOURCES[res.source]}`;

async function removeResource(res: StudyResource) {
  const moduleId = props.selectedModule!.id;
  const ok = await askConfirm({
    title: 'Remover o material?',
    message: `"${res.title}" sai deste módulo.`,
    confirmText: 'Remover',
    danger: true,
  });
  if (ok) emit('remove-resource', moduleId, res.id);
}

const adding = ref(false);
const { draft, take } = useLinkDraft();
function addLink() {
  const payload = take();
  if (!payload || !props.selectedModule) return;
  emit('add-resource', props.selectedModule.id, payload);
  adding.value = false;
}

// ---------- a Pesquisa profunda ----------
const reading = ref(false);
const deep = computed(() => props.track.deepResearch);
const canDig = computed(
  () => !props.researching && webAllowed.value && Boolean(props.deepResearchStatus?.available),
);
const sourcesLabel = computed(() => {
  const count = deep.value?.sources.length ?? 0;
  return count === 1 ? '1 fonte citada' : `${count} fontes citadas`;
});

const deepText = computed(() => {
  const status = props.deepResearchStatus;
  if (deep.value?.status === 'running')
    return {
      title: 'Pesquisando agora',
      text: 'Leva alguns minutos no servidor. Pode seguir estudando.',
    };
  if (deep.value?.status === 'completed')
    return { title: 'O dossiê está pronto', text: `${sourcesLabel.value} sobre a trilha inteira.` };
  if (deep.value?.status === 'failed')
    return { title: 'A pesquisa falhou', text: deep.value.error || 'Tente de novo mais tarde.' };
  const cost = status
    ? ` Reserva ${formatUsd(status.estimatedUsd)} dos ${formatUsd(status.remainingUsd)} de hoje.`
    : '';
  let text = `Lê muitas fontes e cita cada uma, em alguns minutos.${cost}`;
  if (!webAllowed.value) text = 'Precisa da busca na web ligada nesta trilha.';
  else if (status?.reason) text = status.reason;
  return { title: 'Um dossiê da trilha inteira', text };
});

function dig() {
  reading.value = false;
  emit('start-deep');
}
</script>

<style scoped>
.disc {
  --light: #7a6a58;
  --dark: #41352a;
  display: grid;
  flex: none;
  place-items: center;
  width: 38px;
  height: 38px;
  margin: 3px;
  border-radius: 50%;
  background: radial-gradient(circle at 38% 28%, var(--light), var(--dark));
  box-shadow:
    0 0 0 1.5px #3a1d0b,
    0 0 0 3px #c99748,
    0 2px 4px 3px #0002;
  color: #ffe9bd;
}

.disc.is-article {
  --light: #4f7fa8;
  --dark: #274a69;
}

.disc.is-docs {
  --light: #4f8a63;
  --dark: #245438;
}

.disc.is-video {
  --light: #b8492f;
  --dark: #6d1c10;
}

.disc.is-course {
  --light: #8d6bab;
  --dark: #4d2f69;
}

.res-title {
  color: #7a2416;
}

.res-note {
  margin-top: 1px;
  font-style: italic;
}

.link {
  display: block;
  margin-block: -9px -12px;
  color: #7a2416;
  font: 700 0.82rem var(--font-guild-body);
  text-decoration: underline;
}

.is-short {
  --medal: 64px;
}

.deep {
  display: grid;
  gap: 10px;
  margin-top: auto;
  padding-top: 6px;
}

.report {
  white-space: pre-line;
}

.new-link {
  display: grid;
  gap: 11px;
}
</style>
