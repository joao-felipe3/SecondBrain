<!--
  O projeto de estudo na Visão Geral do projeto: a pergunta, a trilha que já existe ou o que mudou no plano. Nada muda
  na Academia sem a pessoa ver antes. Projeto que não é de estudo não mostra nada.
-->
<template>
  <section v-if="text" class="project-study-panel" aria-label="Estudo na Academia">
    <template v-if="track?.connected">
      <p class="project-study-text">
        <NuxtLink :to="trackPath" class="project-study-link">Trilha na Academia</NuxtLink>:
        {{ track.completedModules }} de {{ track.totalModules }} módulos.
        <template v-if="track.next">
          Próximo: <strong>{{ track.next.title }}</strong
          >.
        </template>
      </p>
      <p v-if="pendingText" class="project-study-text">
        {{ pendingText }}
        <button type="button" class="project-study-link" @click="dialogOpen = true">Conferir</button>
      </p>
      <div class="project-study-tiles">
        <NuxtLink :to="`${trackPath}&abrir=cartoes`"
          >Cartões
          <strong>{{ track.dueCards ? `${track.dueCards} a revisar` : 'em dia' }}</strong></NuxtLink
        >
        <NuxtLink :to="`${trackPath}&abrir=quizzes`"
          >Quizzes <strong>{{ quizText }}</strong></NuxtLink
        >
        <button
          type="button"
          :disabled="!track.notes.length"
          :aria-expanded="notesOpen"
          @click="notesOpen = !notesOpen"
        >
          Anotações <strong>{{ notesText }}</strong>
        </button>
      </div>
      <ul v-if="notesOpen && track.notes.length" class="project-study-notes">
        <li v-for="note in track.notes" :key="note.moduleId">
          <NuxtLink :to="studyRoute(track.id, note.moduleId)">
            <strong>{{ note.title }}</strong> {{ note.excerpt }}
          </NuxtLink>
        </li>
      </ul>
      <div class="project-study-acts">
        <NuxtLink
          v-if="track.next"
          :to="studyRoute(track.id, track.next.id)"
          class="project-study-btn"
          :aria-label="`Estudar agora: ${track.next.title}`"
          >Estudar agora</NuxtLink
        >
        <button type="button" class="project-study-link" :disabled="busy" @click="askRelease">
          Soltar a trilha
        </button>
      </div>
    </template>

    <template v-else>
      <p v-if="!quiet" class="project-study-text">{{ text }}</p>
      <div class="project-study-acts">
        <button
          type="button"
          :class="quiet ? 'project-study-link' : 'project-study-btn'"
          :disabled="busy"
          @click="dialogOpen = true"
        >
          {{ quiet ? 'Estudar este projeto na Academia' : 'Ver como fica' }}
        </button>
        <button v-if="!quiet" type="button" class="project-study-link" :disabled="busy" @click="refuse">
          {{
            study?.state === 'suggested' ? 'Não é de estudo' : track ? 'Soltar a trilha' : 'Agora não'
          }}
        </button>
      </div>
    </template>

    <p v-if="error && !dialogOpen" class="project-study-error" role="alert">{{ error }}</p>

    <StudyProjectDialog
      v-if="study && dialogOpen"
      :study="study"
      :busy="busy"
      :error="error"
      @close="dialogOpen = false"
      @start="confirmStart"
      @sync="confirmSync"
      @bring-back="bringBack"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, ref, toRef, watch } from 'vue';
import { askConfirm } from '~/composables/ui/useConfirm';
import { notify } from '~/composables/ui/useNotice';
import { projectDataVersion } from '~/features/projects/composables/useStudySession';
import type { StartStudyProjectPayload } from '../academy.types';
import { studyRoute } from '../composables/useStudyLinks';
import { useStudyProject } from '../composables/useStudyProject';
import StudyProjectDialog from './StudyProjectDialog.vue';

const props = withDefaults(defineProps<{ projectId: string; active?: boolean }>(), { active: true });
const emit = defineEmits<{ changed: [] }>();

const { study, busy, error, load, start, sync, release, decline, bringBack } = useStudyProject(
  toRef(props, 'projectId'),
);
const dialogOpen = ref(false);
const notesOpen = ref(false);

const track = computed(() => study.value?.track ?? null);
/** já disse que não quer: fica só a porta, sem pergunta */
const quiet = computed(() => !track.value && Boolean(study.value?.declined));

const text = computed(() => {
  const view = study.value;
  if (!view || view.state === 'none') return '';
  const current = view.track;
  if (current) {
    return `A trilha “${current.title}” aponta para este projeto, mas ainda não acompanha as tarefas.`;
  }
  return view.state === 'suggested'
    ? 'Parece um projeto de estudo. Quer estudá-lo na Academia, com resumos, cartões e revisão?'
    : 'Este projeto de estudo ainda não tem trilha na Academia, com resumos, cartões e revisão.';
});

const trackPath = computed(() => `/academy?trilha=${track.value?.id}`);
const quizText = computed(() => {
  const { open = 0, lastScore = null } = track.value?.quizzes ?? {};
  if (open) return `${open} por fazer`;
  return lastScore === null ? 'nenhum ainda' : `último ${lastScore}%`;
});
const notesText = computed(() => {
  const count = track.value?.notes.length ?? 0;
  if (!count) return 'nenhuma';
  return count === 1 ? '1 módulo' : `${count} módulos`;
});

const pendingText = computed(() => {
  const { count = 0, skipped = 0, left = 0 } = study.value?.sync ?? {};
  if (count === 1) return 'Uma mudança do projeto ainda não está na trilha.';
  if (count) return `${count} mudanças do projeto ainda não estão na trilha.`;
  const out = skipped + left;
  if (!out) return '';
  return out === 1
    ? 'Um item do projeto está fora da trilha.'
    : `${out} itens do projeto estão fora da trilha.`;
});

watch(
  () => [props.projectId, props.active, projectDataVersion.value] as const,
  ([id, active], before) => {
    if (id !== before?.[0]) {
      study.value = null;
      dialogOpen.value = false;
      notesOpen.value = false;
    }
    if (active) void load();
  },
  { immediate: true },
);

function done(message: string) {
  dialogOpen.value = false;
  notify(message, 'success');
  emit('changed');
}

async function confirmStart(payload: StartStudyProjectPayload) {
  const adopting = Boolean(track.value);
  if (await start(payload)) {
    done(adopting ? 'A trilha agora acompanha o projeto.' : 'Trilha criada na Academia.');
  }
}

async function confirmSync() {
  if (await sync()) done('Trilha atualizada.');
}

async function askRelease() {
  const ok = await askConfirm({
    title: 'Soltar a trilha?',
    message:
      'Ela continua na Academia com os resumos, os cartões e as anotações, mas deixa de acompanhar as tarefas. O projeto fica como está.',
    confirmText: 'Soltar',
  });
  if (ok && (await release())) done('A trilha ficou solta na Academia.');
}

async function refuse() {
  if (track.value) return askRelease();
  await decline();
}
</script>

<style scoped>
.project-study-panel {
  padding: 0.6rem 0.85rem;
  border: 1px solid rgba(110, 70, 30, 0.25);
  border-left: 6px solid var(--guild-wax-blue, #20579a);
  border-radius: 8px;
  background: rgba(255, 252, 244, 0.92);
  color: #2f1f10;
  font-size: 0.88rem;
}

.project-study-text {
  margin: 0 0 0.3rem;
  line-height: 1.4;
}

.project-study-tiles {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.4rem;
  margin: 0.4rem 0;
}

.project-study-tiles > * {
  min-width: 0;
  padding: 0.3rem 0.35rem;
  border: 1px solid rgba(110, 70, 30, 0.3);
  border-radius: 6px;
  background: rgba(214, 178, 110, 0.18);
  color: inherit;
  font: inherit;
  font-size: 0.78rem;
  line-height: 1.3;
  text-align: center;
  text-decoration: none;
  cursor: pointer;
}

.project-study-tiles > :disabled {
  cursor: default;
}

.project-study-tiles strong {
  display: block;
}

.project-study-notes {
  max-height: 9rem;
  margin: 0 0 0.4rem;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}

.project-study-notes a {
  display: block;
  padding: 0.35rem 0;
  border-top: 1px dashed rgba(110, 70, 30, 0.25);
  color: inherit;
  text-decoration: none;
  overflow-wrap: anywhere;
}

.project-study-acts {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem 1rem;
}

.project-study-btn {
  display: inline-flex;
  align-items: center;
  min-height: 2.1rem;
  padding: 0.2rem 0.8rem;
  border: 1px solid #123a6b;
  border-radius: 6px;
  background: #20579a;
  color: #fff;
  font: inherit;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
}

.project-study-link {
  padding: 0.25rem 0;
  border: 0;
  background: none;
  color: #7a4a16;
  font: inherit;
  font-weight: 700;
  text-decoration: underline;
  cursor: pointer;
}

.project-study-panel :is(.project-study-btn, .project-study-link):disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.project-study-error {
  margin: 0.3rem 0 0;
  color: var(--guild-wax-red, #a61b2b);
}

@media (pointer: coarse) {
  .project-study-btn,
  .project-study-link {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
  }

  /* no meio da frase, o toque cresce sem afastar as linhas */
  .project-study-text .project-study-link {
    margin: -0.7rem 0;
  }
}
</style>
