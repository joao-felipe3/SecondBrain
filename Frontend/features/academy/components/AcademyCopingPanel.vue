<template>
  <section class="academy-focus-card academy-coping-box" aria-labelledby="coping-heading">
    <div class="academy-coping-head">
      <div>
        <h3 id="coping-heading">Radar de Bloqueios e Destravamento</h3>
        <p class="academy-section-sub">
          {{
            diagnostics?.summary ??
            'Ao sentir travamento ou fadiga, peça uma alternativa curta sem culpa.'
          }}
        </p>
      </div>
      <span v-if="diagnostics" class="academy-badge" :class="`is-block-${diagnostics.severity}`">
        {{
          diagnostics.severity === 'high'
            ? 'Alerta de fadiga/bloqueio'
            : diagnostics.severity === 'mild'
              ? 'Sinal leve de atrito'
              : 'Ritmo saudável'
        }}
      </span>
    </div>

    <ul v-if="diagnostics?.signals.length" class="academy-signal-list">
      <li v-for="sig in diagnostics.signals" :key="sig.code" class="academy-signal-item">
        <strong>{{ sig.label }}:</strong> {{ sig.detail }}
      </li>
    </ul>

    <div class="academy-coping-prompt-row">
      <input
        v-model="symptom"
        type="text"
        maxlength="600"
        placeholder="O que travou agora? (opcional, ex.: perdi o fio na parte de recursão)"
        :disabled="loading"
      />
    </div>

    <div class="academy-coping-grid" role="group" aria-label="Alternativas para destravar">
      <button
        v-for="kind in COPING_KINDS"
        :key="kind"
        type="button"
        class="academy-coping-btn"
        :class="{ 'is-recommended': diagnostics?.blocked && diagnostics.recommendedKind === kind }"
        :disabled="loading"
        @click="ask(kind)"
      >
        <strong>{{ COPING_KIND_LABELS[kind].icon }} {{ COPING_KIND_LABELS[kind].label }}</strong>
        <small>{{ COPING_KIND_LABELS[kind].hint }}</small>
      </button>
    </div>

    <p v-if="loading" class="academy-empty-inline" role="status">
      Preparando intervenção personalizada…
    </p>

    <article v-else-if="intervention" class="academy-intervention-card">
      <header class="academy-summary-head">
        <strong>{{ intervention.title }}</strong>
        <span class="academy-badge">
          {{ intervention.durationMinutes }} min ·
          {{ intervention.source === 'ai' ? 'Tutor de IA' : 'Modo local' }}
        </span>
      </header>

      <p class="academy-module-summary">{{ intervention.intro }}</p>

      <ol class="academy-intervention-steps">
        <li v-for="step in intervention.steps" :key="step">{{ step }}</li>
      </ol>

      <pre v-if="intervention.workedExample" class="academy-worked-example">{{
        intervention.workedExample
      }}</pre>

      <p v-if="intervention.checkPrompt" class="academy-check-question">
        <strong>Checagem ao concluir:</strong> {{ intervention.checkPrompt }}
      </p>

      <div class="academy-inline-row">
        <button
          type="button"
          class="academy-btn primary"
          @click="$emit('start-timer', intervention.durationMinutes, intervention.kind)"
        >
          ▶ Iniciar cronômetro de {{ intervention.durationMinutes }} min
        </button>
        <button type="button" class="academy-btn ghost" @click="$emit('dismiss')">
          Fechar intervenção
        </button>
      </div>
    </article>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import {
  COPING_KINDS,
  COPING_KIND_LABELS,
  type CopingIntervention,
  type CopingKind,
  type StudyBlockDiagnostics,
} from '../academy-focus.types';

defineProps<{
  diagnostics: StudyBlockDiagnostics | null;
  intervention: CopingIntervention | null;
  loading: boolean;
}>();

const emit = defineEmits<{
  request: [kind: CopingKind, symptom: string];
  'start-timer': [minutes: number, kind: CopingKind];
  dismiss: [];
}>();

const symptom = ref('');

function ask(kind: CopingKind) {
  emit('request', kind, symptom.value.trim());
}
</script>
