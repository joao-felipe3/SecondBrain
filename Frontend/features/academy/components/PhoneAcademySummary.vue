<!-- Os resumos de um módulo no celular: escolher o módulo e a profundidade, ler e, se precisar, gerar de novo. -->
<template>
  <article class="summary-sheet">
    <p v-if="!selectedModule" class="summary-empty">
      A trilha ainda não tem módulos. Monte o roteiro primeiro e volte para pedir as explicações.
    </p>

    <template v-else>
      <div class="module-step">
        <button
          type="button"
          aria-label="Módulo anterior"
          :disabled="index === 0"
          @click="$emit('select-module', track.modules[index - 1]!.id)"
        >
          ‹
        </button>
        <label class="module-pick">
          <span>Módulo {{ index + 1 }} de {{ track.modules.length }}</span>
          <strong>{{ selectedModule.title }}</strong>
          <select
            aria-label="Escolher o módulo"
            :value="selectedModule.id"
            @change="$emit('select-module', ($event.target as HTMLSelectElement).value)"
          >
            <option v-for="(mod, i) in track.modules" :key="mod.id" :value="mod.id">
              {{ i + 1 }}. {{ mod.title }}
            </option>
          </select>
        </label>
        <button
          type="button"
          aria-label="Próximo módulo"
          :disabled="index >= track.modules.length - 1"
          @click="$emit('select-module', track.modules[index + 1]!.id)"
        >
          ›
        </button>
      </div>

      <div class="depths" role="group" aria-label="Profundidade da explicação">
        <button
          v-for="item in SUMMARY_DEPTHS"
          :key="item.id"
          type="button"
          :aria-pressed="depth === item.id"
          :aria-label="written(item.id) ? `${item.label}, já escrito` : item.label"
          @click="depth = item.id"
        >
          {{ item.label }}<i v-if="written(item.id)" aria-hidden="true">✓</i>
        </button>
      </div>

      <p v-if="summaryNotice && asked === leaf" class="summary-notice" role="status">
        {{ summaryNotice }}
      </p>

      <template v-if="current">
        <p class="summary-text">{{ current.summary }}</p>

        <div v-if="current.analogy" class="analogy">
          <PhoneAcademyMedal name="owl" />
          <p><strong>Analogia para fixar</strong>{{ current.analogy }}</p>
        </div>

        <template v-if="current.keyPoints.length">
          <h3 class="summary-heading">Pontos-chave</h3>
          <ul class="points">
            <li v-for="point in current.keyPoints" :key="point">{{ point }}</li>
          </ul>
        </template>

        <p v-if="current.checkQuestion" class="check">
          <strong>Pergunta para conferir</strong>{{ current.checkQuestion }}
        </p>
      </template>

      <div v-else class="summary-blank">
        <PhoneAcademyMedal name="owl" />
        <p>
          <strong>{{ summarizing ? 'O tutor está escrevendo…' : 'Esta página está em branco' }}</strong>
          <template v-if="!summarizing">
            Peça ao tutor a explicação deste módulo no nível “{{ depthLabel }}”.
          </template>
        </p>
      </div>

      <footer class="summary-foot">
        <p v-if="current">
          {{ current.source === 'ai' ? 'Escrito pelo tutor, com IA' : 'Escrito no modo local, sem IA' }}
        </p>
        <button type="button" class="summary-go" :disabled="summarizing" @click="generate">
          {{ summarizing ? 'Gerando…' : current ? 'Gerar de novo' : 'Gerar explicação' }}
        </button>
      </footer>
    </template>
  </article>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { StudyModule, StudySummaryDepth, StudyTrack } from '../academy.types';
import { SUMMARY_DEPTHS } from './academyTabs';
import PhoneAcademyMedal from './PhoneAcademyMedal.vue';

const props = defineProps<{
  track: StudyTrack;
  selectedModule: StudyModule | null;
  summarizing: boolean;
  summaryNotice: string | null;
}>();
const emit = defineEmits<{
  'select-module': [moduleId: string];
  generate: [moduleId: string, depth: StudySummaryDepth];
  /** outra explicação entrou na página: a leitura recomeça do alto */
  turned: [];
}>();

const depth = ref<StudySummaryDepth>('practical');
const index = computed(() =>
  props.track.modules.findIndex((mod) => mod.id === props.selectedModule?.id),
);
/** a explicação à vista; o recado de quem gerou só aparece na que foi pedida */
const leaf = computed(() => `${props.selectedModule?.id}:${depth.value}`);
const asked = ref('');
const depthLabel = computed(() => SUMMARY_DEPTHS.find((item) => item.id === depth.value)!.label);

const find = (wanted: StudySummaryDepth) =>
  props.selectedModule?.summaries.find((item) => item.depth === wanted) ?? null;
const written = (wanted: StudySummaryDepth) => Boolean(find(wanted));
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
watch([leaf, () => current.value?.generatedAt], () => emit('turned'));
</script>

<style scoped>
.summary-sheet {
  display: flex;
  flex-direction: column;
  gap: 11px;
  box-sizing: border-box;
  max-width: 720px;
  min-height: 100%;
  margin: 0 auto;
  padding: 12px 14px 24px;
  border-radius: 4px 10px 0 0;
  background:
    linear-gradient(#fff8e6b8, #f3e2bab8),
    url(/imagens/phone/cotton.webp) center / 256px;
  box-shadow: inset 14px 0 18px -14px #6b431d;
  color: #3a2412;
}

.summary-sheet p,
.summary-sheet ul,
.summary-sheet h3 {
  margin: 0;
}

.module-step {
  display: flex;
  align-items: center;
  border: 1.25px solid #a67e48;
  border-radius: 10px;
  background: #fffaf0aa;
  box-shadow: 0 2px 4px #46280a2e;
}

.module-step > button {
  flex: none;
  width: 46px;
  height: 50px;
  color: #7a2416;
  font-size: 1.6rem;
  line-height: 1;
}

.module-step > button:disabled {
  opacity: 0.28;
}

.module-pick {
  position: relative;
  flex: 1;
  min-width: 0;
  padding: 5px 0 6px;
  text-align: center;
}

.module-pick span {
  display: block;
  color: #6d4c2c;
  font-size: 0.72rem;
  line-height: 1.3;
}

.module-pick strong {
  display: block;
  font-size: 0.89rem;
  font-weight: 700;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

/* a lista do aparelho abre ao tocar no nome */
.module-pick select {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
}

.module-pick:focus-within {
  border-radius: 8px;
  outline: 3px solid #b0451f;
}

.depths {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  overflow: hidden;
  border: 1.25px solid #a67e48;
  border-radius: 10px;
  background: #f3e0b6;
}

.depths button {
  position: relative;
  min-height: 44px;
  padding: 0 4px;
  color: #6b3a12;
  font: 600 0.79rem var(--font-guild-body);
}

.depths button + button {
  border-left: 1.25px solid #a67e48;
}

.depths button[aria-pressed='true'] {
  background: linear-gradient(#9a3524, #6d2014);
  box-shadow: inset 0 0 0 2px #e5b65c66;
  color: #fdeec6;
}

.depths i {
  position: absolute;
  top: 3px;
  right: 6px;
  color: #2f7a4b;
  font: normal 700 0.7rem/1 var(--font-guild-body);
}

.depths button[aria-pressed='true'] i {
  color: #ffe2a0;
}

.summary-notice {
  padding: 7px 10px;
  border-left: 3px solid #b87a1c;
  background: #f2dcae;
  font-size: 0.82rem;
  line-height: 1.35;
}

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

.analogy {
  --medal: 52px;
  display: flex;
  align-items: center;
  gap: 15px;
  padding: 10px 12px 10px 15px;
  border: 1.25px solid #c49a55;
  border-radius: 10px;
  background: #efdcae99;
}

.analogy p {
  min-width: 0;
  font-size: 0.83rem;
  line-height: 1.43;
}

.analogy strong,
.check strong {
  display: block;
  color: #7a2416;
  font-size: 0.77rem;
}

.summary-heading {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #6b3a12;
  font: 400 1.06rem var(--font-guild-title);
}

.summary-heading::after {
  content: '';
  flex: 1;
  height: 1px;
  background: linear-gradient(90deg, #a67e48, #a67e4800);
}

.points {
  display: grid;
  gap: 7px;
  margin-top: -3px !important;
  padding: 0;
  list-style: none;
}

.points li {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  font-size: 0.86rem;
  line-height: 1.38;
}

.points li::before {
  content: '';
  flex: none;
  width: 9px;
  height: 9px;
  margin: 5px 2px 0;
  transform: rotate(45deg);
  background: linear-gradient(135deg, #d8452f, #7d170d);
  box-shadow: 0 0 0 1.5px #c99748;
}

.check {
  padding: 9px 12px;
  border-left: 4px solid #9a3524;
  border-radius: 0 8px 8px 0;
  background: #f4d9bd88;
  font-size: 0.86rem;
  line-height: 1.4;
}

.summary-blank {
  --medal: 92px;
  display: grid;
  flex: 1;
  place-content: center;
  place-items: center;
  gap: 18px;
  padding: 18px 10px;
  text-align: center;
}

.summary-blank p {
  max-width: 17rem;
  color: #6d4c2c;
  font-size: 0.86rem;
  line-height: 1.45;
}

.summary-blank strong {
  display: block;
  margin-bottom: 3px;
  color: #6b3a12;
  font: 400 1.16rem var(--font-guild-title);
}

.summary-empty {
  margin: auto !important;
  max-width: 18rem;
  text-align: center;
}

.summary-foot {
  display: grid;
  gap: 7px;
  margin-top: auto;
}

.summary-foot p {
  color: #7a5a36;
  font-size: 0.72rem;
  text-align: center;
}

.summary-go {
  width: 100%;
  min-height: 46px;
  border: 1px solid #e5b65c;
  border-radius: 10px;
  background: linear-gradient(#9a3524, #631b11);
  box-shadow:
    inset 0 0 0 2px #5a160d,
    inset 0 0 0 3px #e5b65c88,
    0 3px 0 #3d0f08;
  color: #fdeec6;
  font: 700 0.92rem var(--font-guild-body);
}

.summary-go:active:not(:disabled) {
  transform: translateY(2px);
}

.summary-go:disabled {
  opacity: 0.6;
}

.module-step > button:focus-visible,
.depths button:focus-visible,
.summary-go:focus-visible {
  outline: 3px solid #b0451f;
  outline-offset: -2px;
}
</style>
