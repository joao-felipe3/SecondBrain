<template>
  <section class="academy-modal-backdrop" role="dialog" aria-modal="true" :aria-label="heading">
    <form class="academy-modal-card" @submit.prevent="submit">
      <header class="academy-modal-head">
        <div>
          <p class="academy-eyebrow">
            {{ track ? 'Configurar tutor e trilha' : 'Nova trilha de estudo' }}
          </p>
          <h2>{{ heading }}</h2>
        </div>
        <button type="button" class="academy-btn ghost" aria-label="Fechar" @click="$emit('cancel')">
          ✕
        </button>
      </header>

      <div class="academy-form-grid">
        <label class="academy-field">
          <span>Nome da trilha *</span>
          <input
            v-model="form.title"
            type="text"
            required
            maxlength="140"
            placeholder="Ex.: Fundamentos de Filosofia Grega"
          />
        </label>

        <label class="academy-field">
          <span>Tema principal *</span>
          <input
            v-model="form.topic"
            type="text"
            required
            maxlength="180"
            placeholder="Ex.: Pré-socráticos, Platão e Aristóteles"
          />
        </label>

        <label class="academy-field academy-field-full">
          <span>Objetivo de aprendizado</span>
          <input
            v-model="form.goal"
            type="text"
            maxlength="400"
            placeholder="O que você quer ser capaz de fazer ou explicar ao terminar?"
          />
        </label>

        <label class="academy-field academy-field-full">
          <span>Sua base atual (para calibrar pré-requisitos)</span>
          <textarea
            v-model="form.currentBackground"
            rows="2"
            maxlength="600"
            placeholder="Ex.: Já li introduções gerais, mas ainda não estudei textos primários..."
          />
        </label>

        <label class="academy-field">
          <span>Ritmo semanal (horas)</span>
          <input
            v-model.number="form.weeklyHours"
            type="number"
            :min="WEEKLY_HOURS.min"
            :max="WEEKLY_HOURS.max"
          />
        </label>

        <label class="academy-field">
          <span>Projeto da Guilda (opcional)</span>
          <select v-model="form.projectId">
            <option value="">Sem vínculo com projeto</option>
            <option v-for="proj in projects" :key="proj.id" :value="proj.id">
              {{ proj.name }}
            </option>
          </select>
          <small v-if="unlinks">
            Os módulos deixam de acompanhar as tarefas do projeto de antes. Nada é apagado.
          </small>
        </label>
      </div>

      <fieldset class="academy-fieldset">
        <legend>Configuração do Tutor</legend>
        <div class="academy-form-grid">
          <label class="academy-field">
            <span>Nome do tutor</span>
            <input
              v-model="form.tutorName"
              type="text"
              maxlength="80"
              placeholder="Mentor da Academia"
            />
          </label>

          <label class="academy-field">
            <span>Tom de ensino</span>
            <select v-model="form.tone">
              <option v-for="(label, key) in TUTOR_TONE_LABELS" :key="key" :value="key">
                {{ label }}
              </option>
            </select>
          </label>

          <label class="academy-field">
            <span>Complexidade</span>
            <select v-model="form.complexity">
              <option v-for="(label, key) in COMPLEXITY_LABELS" :key="key" :value="key">
                {{ label }}
              </option>
            </select>
          </label>
        </div>
      </fieldset>

      <fieldset class="academy-fieldset">
        <legend>Privacidade e dados enviados à IA</legend>
        <div class="academy-privacy-list">
          <label class="academy-check">
            <input v-model="form.allowAi" type="checkbox" />
            <span>
              <strong>Usar IA nesta trilha</strong>
              <small>Se desligar, a Academia usa apenas o planejador local editável.</small>
            </span>
          </label>

          <label class="academy-check" :class="{ 'is-disabled': !form.allowAi }">
            <input v-model="form.shareBackground" type="checkbox" :disabled="!form.allowAi" />
            <span>
              <strong>Compartilhar minha base atual</strong>
              <small>Ajuda o tutor a sugerir módulos de aquecimento sob medida.</small>
            </span>
          </label>

          <label class="academy-check" :class="{ 'is-disabled': !form.allowAi }">
            <input v-model="form.shareStudyHistory" type="checkbox" :disabled="!form.allowAi" />
            <span>
              <strong>Compartilhar histórico de módulos concluídos</strong>
              <small>Opt-in: desligado por padrão até você autorizar.</small>
            </span>
          </label>

          <label class="academy-check" :class="{ 'is-disabled': !form.allowAi }">
            <input v-model="form.allowWebResearch" type="checkbox" :disabled="!form.allowAi" />
            <span>
              <strong>Permitir pesquisa na web nesta trilha</strong>
              <small>Necessário para curadoria de links e pesquisa profunda sob demanda.</small>
            </span>
          </label>

          <label class="academy-check" :class="{ 'is-disabled': !form.allowAi }">
            <input v-model="form.useMyNotes" type="checkbox" :disabled="!form.allowAi" />
            <span>
              <strong>Usar as minhas notas</strong>
              <small
                >A IA lê a nota quando você pede cartões a partir dela. As particulares nunca vão.</small
              >
            </span>
          </label>
        </div>
      </fieldset>

      <label v-if="!track" class="academy-check academy-autoplan">
        <input v-model="autoPlan" type="checkbox" />
        <span>
          <strong>Mapear pré-requisitos e gerar roadmap inicial ao criar</strong>
        </span>
      </label>

      <footer class="academy-modal-actions">
        <button type="button" class="academy-btn ghost" :disabled="saving" @click="$emit('cancel')">
          Cancelar
        </button>
        <button type="submit" class="academy-btn primary" :disabled="saving || !canSubmit">
          {{ saving ? 'Salvando…' : track ? 'Salvar configurações' : 'Criar trilha' }}
        </button>
      </footer>
    </form>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  COMPLEXITY_LABELS,
  TUTOR_TONE_LABELS,
  type StudyTrack,
  type StudyTrackPayload,
} from '../academy.types';
import { useTrackForm, WEEKLY_HOURS } from '../composables/useTrackForm';

const props = defineProps<{
  track?: StudyTrack | null;
  projects: Array<{ id: string; name: string }>;
  saving: boolean;
}>();

const emit = defineEmits<{
  cancel: [];
  save: [payload: StudyTrackPayload, autoPlan: boolean];
}>();

const heading = computed(() =>
  props.track ? `Editar · ${props.track.title}` : 'Inicializar Tutor e Trilha',
);

const { form, payload, canSubmit, unlinks } = useTrackForm(props.track);
const autoPlan = ref(true);

function submit() {
  if (canSubmit.value) emit('save', payload(), autoPlan.value);
}
</script>
