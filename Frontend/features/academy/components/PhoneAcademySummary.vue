<!-- Os resumos de um módulo no celular: escolher o módulo e a profundidade, ler e, se precisar, gerar de novo. -->
<template>
  <PhoneAcademyPage ref="page" title="Resumos" :sub="track.title" art="book" @close="$emit('close')">
    <div v-if="!selectedModule" class="lf-blank">
      <PhoneAcademyMedal name="page" />
      <p>
        <strong>Nada para explicar ainda</strong>
        Monte o roteiro primeiro e volte para pedir as explicações de cada módulo.
      </p>
    </div>

    <template v-else>
      <PhoneAcademyModuleStep
        :modules="track.modules"
        :selected-id="selectedModule.id"
        @select="$emit('select-module', $event)"
      />
      <PhoneAcademySeg
        v-model="depth"
        class="depths"
        label="Profundidade da explicação"
        :options="depths"
      />

      <p v-if="summaryNotice && asked === leaf" class="lf-notice summary-notice" role="status">
        {{ summaryNotice }}
      </p>

      <template v-if="current">
        <p class="summary-text">{{ current.summary }}</p>

        <div v-if="current.analogy" class="lf-box">
          <PhoneAcademyMedal name="owl" />
          <div><strong>Analogia para fixar</strong>{{ current.analogy }}</div>
        </div>

        <template v-if="current.keyPoints.length">
          <h3 class="lf-heading">Pontos-chave</h3>
          <ul class="lf-points">
            <li v-for="point in current.keyPoints" :key="point">{{ point }}</li>
          </ul>
        </template>

        <p v-if="current.checkQuestion" class="check">
          <strong>Pergunta para conferir</strong>{{ current.checkQuestion }}
        </p>
      </template>

      <div v-else class="lf-blank summary-blank">
        <PhoneAcademyMedal name="owl" />
        <p>
          <strong>{{ summarizing ? 'O tutor está escrevendo…' : 'Esta página está em branco' }}</strong>
          <template v-if="!summarizing">
            Peça ao tutor a explicação deste módulo no nível “{{ depthLabel }}”.
          </template>
        </p>
      </div>

      <footer class="summary-foot">
        <p v-if="current" class="lf-small lf-center">
          {{ current.source === 'ai' ? 'Escrito pelo tutor, com IA' : 'Escrito no modo local, sem IA' }}
        </p>
        <button type="button" class="lf-go summary-go" :disabled="summarizing" @click="generate">
          {{ summarizing ? 'Gerando…' : current ? 'Gerar de novo' : 'Gerar explicação' }}
        </button>
      </footer>
    </template>
  </PhoneAcademyPage>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { StudyModule, StudySummaryDepth, StudyTrack } from '../academy.types';
import { SUMMARY_DEPTHS } from './academyTabs';
import PhoneAcademyMedal from './PhoneAcademyMedal.vue';
import PhoneAcademyModuleStep from './PhoneAcademyModuleStep.vue';
import PhoneAcademyPage from './PhoneAcademyPage.vue';
import PhoneAcademySeg from './PhoneAcademySeg.vue';

const props = defineProps<{
  track: StudyTrack;
  selectedModule: StudyModule | null;
  summarizing: boolean;
  summaryNotice: string | null;
}>();
const emit = defineEmits<{
  close: [];
  'select-module': [moduleId: string];
  generate: [moduleId: string, depth: StudySummaryDepth];
}>();

const depth = ref<StudySummaryDepth>('practical');
/** a explicação à vista; o recado de quem gerou só aparece na que foi pedida */
const leaf = computed(() => `${props.selectedModule?.id}:${depth.value}`);
const asked = ref('');
const depthLabel = computed(() => SUMMARY_DEPTHS.find((item) => item.id === depth.value)!.label);

const find = (wanted: StudySummaryDepth) =>
  props.selectedModule?.summaries.find((item) => item.depth === wanted) ?? null;
const depths = computed(() =>
  SUMMARY_DEPTHS.map(({ id, label }) => ({ id, label, done: Boolean(find(id)) })),
);
const current = computed(() => find(depth.value));

function generate() {
  if (!props.selectedModule) return;
  asked.value = leaf.value;
  emit('generate', props.selectedModule.id, depth.value);
}

// ao trocar de módulo, abre numa explicação que existe, se a do nível escolhido ainda não foi escrita
watch(
  () => props.selectedModule?.id,
  () => {
    if (!current.value) depth.value = props.selectedModule?.summaries[0]?.depth ?? depth.value;
  },
  { immediate: true },
);

// outra explicação entrou na página: a leitura recomeça do alto
const page = ref<InstanceType<typeof PhoneAcademyPage> | null>(null);
watch([leaf, () => current.value?.generatedAt], () => page.value?.scrollToTop());
</script>

<style scoped>
.summary-text {
  font-size: 0.9rem;
  line-height: 1.55;
  overflow-wrap: anywhere;
  white-space: pre-line;
}

.summary-text::first-letter {
  float: left;
  padding: 5px 7px 0 0;
  color: #9a2f1c;
  font: 400 2.75rem/0.82 var(--font-guild-title);
}

.check {
  padding: 9px 12px;
  border-left: 4px solid #9a3524;
  border-radius: 0 8px 8px 0;
  background: #f4d9bd88;
  font-size: 0.86rem;
  line-height: 1.4;
}

.check strong {
  display: block;
  color: #7a2416;
  font-size: 0.77rem;
}

.summary-foot {
  display: grid;
  gap: 7px;
  margin-top: auto;
}
</style>
