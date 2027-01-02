<!-- O que vai acontecer na trilha, para conferir antes: criar pelo plano, ligar a que já existe ou trazer as mudanças. -->
<template>
  <v-dialog :model-value="true" max-width="560" scrollable @update:model-value="$emit('close')">
    <v-card class="project-study-dialog">
      <v-card-title class="project-study-title">{{ title }}</v-card-title>
      <v-card-text class="project-study-body">
        <p class="project-study-lead">{{ lead }}</p>

        <details v-if="creating && groups.length" class="project-study-group">
          <summary>Ver os módulos</summary>
          <ul>
            <li v-for="row in groups[0]!.rows" :key="row.id">
              <span>{{ row.title }}</span> <small>{{ row.note }}</small>
            </li>
          </ul>
        </details>
        <template v-else>
          <section v-for="group in groups" :key="group.title" class="project-study-group">
            <h5>{{ group.title }} ({{ group.rows.length }})</h5>
            <ul>
              <li v-for="row in group.rows" :key="row.id">
                <span>{{ row.title }}</span> <small>{{ row.note }}</small>
              </li>
            </ul>
          </section>
        </template>

        <p v-if="study.sync.left" class="project-study-note">
          {{ study.sync.left }} ficam de fora: uma trilha vai até 120 módulos.
        </p>
        <p v-if="study.sync.skipped" class="project-study-note">
          {{ study.sync.skipped }} ficam de fora porque você tirou da trilha.
          <button
            type="button"
            class="project-study-again"
            :disabled="busy"
            @click="$emit('bring-back')"
          >
            Trazer de volta
          </button>
        </p>

        <template v-if="creating">
          <label class="project-study-field is-hours">
            Horas por semana
            <input v-model.number="weeklyHours" type="number" min="1" max="60" />
          </label>
          <label class="project-study-field">
            O que você já sabe? (opcional)
            <textarea
              v-model="background"
              rows="2"
              maxlength="600"
              placeholder="Ex.: já li até a metade, mas vou recomeçar"
            />
          </label>
          <fieldset class="project-study-keys">
            <legend>Privacidade (dá para mudar depois)</legend>
            <label v-for="key in PRIVACY_KEYS" :key="key">
              <input
                v-model="privacy[key]"
                type="checkbox"
                :disabled="key !== 'allowAi' && !privacy.allowAi"
              />
              {{ PRIVACY_LABELS[key] }}
            </label>
          </fieldset>
        </template>

        <p v-if="error" class="project-study-error" role="alert">{{ error }}</p>
      </v-card-text>
      <v-card-actions class="project-study-actions">
        <v-btn variant="flat" class="guild-btn guild-btn--ink" :disabled="busy" @click="$emit('close')">
          {{ nothing ? 'Fechar' : 'Cancelar' }}
        </v-btn>
        <v-btn
          v-if="!nothing"
          variant="flat"
          class="guild-btn guild-btn--gold project-study-confirm"
          :loading="busy"
          :disabled="busy"
          @click="confirm"
        >
          {{ creating ? 'Criar trilha' : connected ? 'Atualizar trilha' : 'Ligar ao projeto' }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import {
  PRIVACY_LABELS,
  formatStudyDuration,
  type StartStudyProjectPayload,
  type StudyPrivacy,
  type StudyProject,
} from '../academy.types';
import { syncGroups } from '../composables/useStudyProject';

const props = defineProps<{ study: StudyProject; busy: boolean; error: string }>();
const emit = defineEmits<{
  close: [];
  start: [payload: StartStudyProjectPayload];
  sync: [];
  'bring-back': [];
}>();

const PRIVACY_KEYS = Object.keys(PRIVACY_LABELS) as (keyof StudyPrivacy)[];

const creating = computed(() => !props.study.track);
const connected = computed(() => Boolean(props.study.track?.connected));
const groups = computed(() => syncGroups(props.study.sync));
/** sem nada para aplicar; a trilha nova pode nascer vazia */
const nothing = computed(() => !creating.value && !props.study.sync.count);

const weeklyHours = ref(Math.round(props.study.project.weeklyHours ?? 4) || 4);
const background = ref('');
const privacy = reactive<StudyPrivacy>({ ...props.study.privacy });

const title = computed(() => {
  if (creating.value) return 'Estudar na Academia';
  return connected.value ? 'O que mudou no projeto' : 'Ligar a trilha ao projeto';
});

const lead = computed(() => {
  const { add, count } = props.study.sync;
  if (creating.value) {
    if (!add.length) {
      return 'O projeto ainda não tem tarefas. A trilha nasce vazia, e os módulos entram quando o plano existir.';
    }
    const total = formatStudyDuration(add.reduce((sum, { minutes }) => sum + minutes, 0));
    const of = add.some(({ packageId }) => packageId) ? 'pacote ou tarefa' : 'tarefa';
    const many = add.length === 1 ? '1 módulo' : `${add.length} módulos`;
    return `A trilha nasce com ${many}, um para cada ${of}, com as mesmas estimativas (${total}). Concluir de um lado conclui do outro, e o tempo de estudo conta no projeto.`;
  }
  if (!count) return 'A trilha está igual ao plano do projeto.';
  return connected.value
    ? 'Confira antes de aplicar. Resumos, cartões e anotações não são apagados.'
    : 'Concluir de um lado passa a concluir do outro, e o tempo de estudo conta no projeto. Resumos, cartões e anotações não são apagados.';
});

function confirm() {
  if (connected.value) return emit('sync');
  if (!creating.value) return emit('start', {});
  emit('start', {
    currentBackground: background.value.trim(),
    weeklyHours: Math.max(1, Math.min(60, Math.round(Number(weeklyHours.value)) || 4)),
    privacy: { ...privacy },
  });
}
</script>

<style scoped>
.project-study-dialog {
  background: hsl(38, 45%, 92%);
  color: #3d2814;
}

.project-study-title {
  color: #5a3416;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.1rem;
}

.project-study-body {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  font-size: 0.88rem;
  letter-spacing: normal;
}

.project-study-dialog .project-study-body {
  padding: 0.25rem 1rem 0.5rem;
}

.project-study-lead,
.project-study-note,
.project-study-error {
  margin: 0;
  line-height: 1.4;
}

.project-study-group summary {
  color: #7a4a16;
  font-weight: 700;
  cursor: pointer;
}

.project-study-group h5 {
  margin: 0 0 0.15rem;
  font-size: 0.86rem;
}

.project-study-group ul {
  max-height: 9.5rem;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}

.project-study-group li {
  padding: 0.25rem 0;
  border-top: 1px dashed rgba(110, 70, 30, 0.25);
  overflow-wrap: anywhere;
}

.project-study-group small,
.project-study-note {
  color: #6b4f3a;
  font-size: 0.8rem;
}

details.project-study-group small {
  white-space: nowrap;
}

.project-study-again {
  color: #7a4a16;
  font: inherit;
  font-weight: 700;
  text-decoration: underline;
}

.project-study-field {
  display: grid;
  gap: 0.25rem;
  font-size: 0.82rem;
  font-weight: 600;
}

.project-study-field :is(input, textarea) {
  padding: 0.35rem 0.5rem;
  border: 1px solid rgba(110, 70, 30, 0.4);
  border-radius: 6px;
  background: #fffaf0;
  color: #3d2814;
  font: inherit;
  font-weight: 400;
}

.project-study-field.is-hours {
  grid-template-columns: 1fr 5rem;
  align-items: center;
}

.project-study-keys {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
  gap: 0.1rem 0.8rem;
  padding: 0;
  border: 0;
}

.project-study-keys legend {
  font-size: 0.82rem;
  font-weight: 600;
}

.project-study-keys label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 1.9rem;
}

.project-study-error {
  color: var(--guild-wax-red, #a61b2b);
}

@media (pointer: coarse) {
  .project-study-keys label {
    min-height: 2.4rem;
  }
}
</style>
