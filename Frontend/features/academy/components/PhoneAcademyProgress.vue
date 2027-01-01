<!-- O progresso da trilha no celular: a proficiência, os números e uma barra por módulo. -->
<template>
  <PhoneAcademyPage title="Progresso" :sub="sub" art="window" @close="$emit('close')">
    <p v-if="error" class="lf-notice is-error" role="alert">{{ error }}</p>
    <p v-if="notice" class="lf-notice" role="status">{{ notice }}</p>

    <p v-if="!progress" class="lf-small lf-center" role="status">
      {{ loading ? 'Somando o que você já fez…' : '' }}
    </p>

    <template v-else>
      <div class="overall">
        <span class="ring" :style="{ '--p': progress.overallProficiency }">
          {{ progress.overallProficiency }}%
        </span>
        <div>
          <strong>{{ progress.tierLabel }}</strong>
          <p class="lf-small">Junta módulos, tempo de estudo, cartões e quizzes.</p>
        </div>
      </div>

      <article v-if="assessment" class="lf-box diagnosis">
        <div>
          <strong>Diagnóstico: {{ assessment.levelLabel }} ({{ assessment.overallScore }}%)</strong>
          <template v-if="assessment.strengths.length">
            <h4>Pontos fortes</h4>
            <ul class="lf-points">
              <li v-for="item in assessment.strengths" :key="item">{{ item }}</li>
            </ul>
          </template>
          <template v-if="assessment.gaps.length">
            <h4>Onde firmar</h4>
            <ul class="lf-points">
              <li v-for="item in assessment.gaps" :key="item">{{ item }}</li>
            </ul>
          </template>
          <h4>Próximo passo</h4>
          <p>{{ assessment.nextStep }}</p>
          <p class="lf-small">
            {{ assessment.usedAi ? 'Escrito pelo tutor, com IA' : 'Feito no modo local, sem IA' }}
          </p>
        </div>
      </article>

      <div class="stats">
        <div>
          <PhoneAcademyMedal name="map" />
          <span>
            <strong>{{ progress.totals.modulesCompleted }} de {{ progress.totals.totalModules }}</strong>
            módulos
          </span>
        </div>
        <div>
          <PhoneAcademyMedal name="scrolls" />
          <span>
            <strong>
              {{ progress.totals.flashcardsMature }} de {{ progress.totals.flashcardsTotal }}
            </strong>
            cartões firmes
          </span>
        </div>
        <div>
          <PhoneAcademyMedal name="quill" />
          <span>
            <strong>{{
              progress.totals.averageQuizScore == null ? '–' : `${progress.totals.averageQuizScore}%`
            }}</strong>
            média nos quizzes
          </span>
        </div>
        <NuxtLink v-if="gameOn" to="/evolution">
          <PhoneAcademyMedal name="tree" />
          <span>
            <strong>Nível {{ progress.skillTree.level }}</strong>
            {{ points }} ›
          </span>
        </NuxtLink>
        <div v-else>
          <PhoneAcademyMedal name="tree" />
          <span>
            <strong>{{ progress.totals.studyDays }}</strong>
            {{ progress.totals.studyDays === 1 ? 'dia de estudo' : 'dias de estudo' }}
          </span>
        </div>
      </div>

      <template v-if="progress.modules.length">
        <h3 class="lf-heading">Por módulo</h3>
        <ul class="bars">
          <li v-for="mod in progress.modules" :key="mod.id">
            <button
              type="button"
              :aria-expanded="openId === mod.id"
              @click="openId = openId === mod.id ? '' : mod.id"
            >
              <span>{{ mod.order + 1 }}. {{ mod.title }}</span>
              <b>{{ mod.proficiency }}%</b>
              <i aria-hidden="true"><u :style="{ width: `${mod.proficiency}%` }" /></i>
            </button>
            <p v-if="openId === mod.id" class="lf-small">{{ detailOf(mod) }}</p>
          </li>
        </ul>
      </template>
    </template>

    <template #foot>
      <div class="lf-row">
        <button
          type="button"
          class="lf-go"
          :disabled="assessing || loading || !progress"
          @click="assess"
        >
          {{ assessing ? 'Analisando…' : 'Pedir diagnóstico' }}
        </button>
        <button type="button" class="lf-plain" :disabled="exporting" @click="choosing = true">
          <Download :size="18" aria-hidden="true" />{{ exporting ? 'Salvando…' : 'Exportar' }}
        </button>
      </div>
    </template>

    <PhoneAcademyBottom v-if="choosing" title="Exportar em Markdown" @close="choosing = false">
      <p class="lf-small">
        Roteiro, notas, resumos, cartões, quizzes, sessões e a conversa com o tutor.
      </p>
      <button type="button" class="lf-plain" @click="save(() => exportTrackMarkdown(track.id))">
        Só esta trilha
      </button>
      <button type="button" class="lf-plain" @click="save(exportAllMarkdown)">A Academia inteira</button>
    </PhoneAcademyBottom>
  </PhoneAcademyPage>
</template>

<script setup lang="ts">
import { Download } from 'lucide-vue-next';
import { computed, onMounted, ref } from 'vue';
import { useGameOn } from '~/composables/useGameSwitch';
import { formatStudyDuration, type StudyTrack } from '../academy.types';
import { PROFICIENCY_TIER_LABELS, type ModuleProficiency } from '../academy-mastery.types';
import { useAcademyMastery } from '../composables/useAcademyMastery';
import PhoneAcademyBottom from './PhoneAcademyBottom.vue';
import PhoneAcademyMedal from './PhoneAcademyMedal.vue';
import PhoneAcademyPage from './PhoneAcademyPage.vue';

const props = defineProps<{ track: StudyTrack }>();
defineEmits<{ close: [] }>();

const gameOn = useGameOn();
const {
  progress,
  assessment,
  loading,
  assessing,
  exporting,
  notice,
  error,
  loadProgress,
  assessProficiency,
  exportTrackMarkdown,
  exportAllMarkdown,
} = useAcademyMastery();

onMounted(() => void loadProgress(props.track.id));

const sub = computed(() => {
  const totals = progress.value?.totals;
  if (!totals?.studyMinutes) return props.track.title;
  const days = totals.studyDays === 1 ? '1 dia' : `${totals.studyDays} dias`;
  return `${formatStudyDuration(totals.studyMinutes)} de estudo em ${days}`;
});

const points = computed(() => {
  const count = progress.value!.skillTree.availablePoints;
  if (!count) return 'ver a árvore';
  return count === 1 ? '1 ponto na árvore' : `${count} pontos na árvore`;
});

/** as contas de um módulo só aparecem quando a pessoa toca na barra dele */
const openId = ref('');
function detailOf(mod: ModuleProficiency): string {
  const parts = [
    PROFICIENCY_TIER_LABELS[mod.tier],
    `${formatStudyDuration(mod.loggedMinutes)} de ${formatStudyDuration(mod.estimatedMinutes)}`,
    `${mod.matureCount} de ${mod.flashcardsCount} cartões firmes`,
  ];
  if (mod.quizScore !== null) parts.push(`quiz ${mod.quizScore}%`);
  return parts.join(' · ');
}

const assess = () => void assessProficiency(props.track.id);

const choosing = ref(false);
function save(exporter: () => Promise<unknown>) {
  choosing.value = false;
  void exporter();
}
</script>

<style scoped src="./PhoneAcademyProgress.css"></style>
