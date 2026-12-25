<template>
  <!-- Objetivo SMART: à esquerda o resumo e o tamanho real da meta; à direita os cinco critérios.
       Os riscos têm página própria (a lista do SMART era uma segunda versão, sem ações) -->
  <v-sheet class="page-container smart-spread" elevation="0" color="transparent">
    <!-- LEFT PAGE -->
    <v-sheet class="page smart-page" elevation="0" color="transparent">
      <div v-if="!project?.smartObjective" class="ai-planning-prompt">
        <span class="prompt-emblem" aria-hidden="true">🎯</span>
        <h3 class="page-title">Planejamento com IA</h3>
        <p class="prompt-text">
          Responda algumas perguntas e a IA monta o objetivo SMART: o que alcançar, como medir, em
          quantas horas por semana e até quando.
        </p>
        <v-btn
          variant="flat"
          size="large"
          class="guild-btn guild-btn--gold start-planning-btn"
          prepend-icon="mdi-creation"
          @click="openPlannerDialog"
        >
          Iniciar Planejamento com IA
        </v-btn>
      </div>

      <template v-else>
        <div class="smart-head">
          <h3 class="page-title">📌 Resumo</h3>
          <v-btn
            v-if="!editing"
            variant="flat"
            size="small"
            class="guild-btn guild-btn--wood replan-btn"
            prepend-icon="mdi-creation"
            @click="openPlannerDialog"
          >
            Replanejar
          </v-btn>
        </div>

        <v-textarea
          v-if="editing"
          v-model="local.smartObjective.summary"
          label="Resumo"
          variant="outlined"
          rows="6"
          auto-grow
          hide-details
          @update:model-value="emitSmartField('summary', $event)"
        />
        <p v-else class="smart-summary">{{ project.smartObjective.summary }}</p>

        <section
          v-if="!editing && reality"
          class="smart-reality"
          :class="{ 'is-adjusted': reality.adjusted }"
        >
          <h4 class="smart-card-title">📐 Tamanho real da meta</h4>
          <dl class="reality-list">
            <div>
              <dt>Esforço estimado</dt>
              <dd>{{ reality.effortText }}</dd>
            </div>
            <div v-if="project.smartObjective.weeklyHours">
              <dt>Horas por semana</dt>
              <dd>{{ project.smartObjective.weeklyHours }}h</dd>
            </div>
            <div v-if="reality.deadlineText">
              <dt>Prazo {{ reality.adjusted ? 'ajustado' : 'final' }}</dt>
              <dd>{{ reality.deadlineText }}</dd>
            </div>
          </dl>
          <p v-if="reality.paceText" class="smart-note">{{ reality.paceText }}</p>
          <p v-if="reality.adjustmentText" class="smart-note">{{ reality.adjustmentText }}</p>
          <p v-if="reality.basis" class="smart-note">Base: {{ reality.basis }}</p>
        </section>

        <p v-else-if="!editing && project.smartObjective.weeklyHours" class="smart-note">
          🕒 {{ project.smartObjective.weeklyHours }}h por semana.
        </p>
      </template>

      <WoopCard
        v-if="!editing && resolveProjectId(project)"
        collapsible
        :project-id="resolveProjectId(project)"
        :target-name="project?.name || ''"
        :target-description="project?.smartObjective?.summary || project?.description || ''"
      />
    </v-sheet>

    <!-- RIGHT PAGE -->
    <v-sheet class="page smart-page" elevation="0" color="transparent">
      <template v-if="project?.smartObjective">
        <h3 class="page-title">🎯 Critérios SMART</h3>

        <template v-if="editing">
          <v-textarea
            v-for="criterion in CRITERIA"
            :key="criterion.field"
            v-model="local.smartObjective[criterion.field]"
            :label="`${criterion.icon} ${criterion.title}`"
            variant="outlined"
            rows="2"
            auto-grow
            hide-details
            @update:model-value="emitSmartField(criterion.field, $event)"
          />
        </template>

        <template v-else>
          <section v-for="criterion in CRITERIA" :key="criterion.field" class="smart-card">
            <h4 class="smart-card-title">{{ criterion.icon }} {{ criterion.title }}</h4>
            <p class="smart-text">{{ project.smartObjective[criterion.field] || 'Não definido' }}</p>
          </section>

          <button type="button" class="smart-link go-risks" @click="emit('go-to', 'riscos')">
            ⚠️ Ver o que pode atrapalhar, na página de Riscos →
          </button>
        </template>
      </template>
    </v-sheet>

    <!-- Dialog de Planejamento -->
    <ProjectPlannerDialog
      v-model="showPlannerDialog"
      :project-id="resolveProjectId(project)"
      :project-name="project?.name || ''"
      :project-description="project?.description || ''"
      :short-term-goal="project?.shortTermGoal"
      :mid-term-goal="project?.midTermGoal"
      :long-term-goal="project?.longTermGoal"
      @objective-generated="emit('smart-objective-updated')"
    />
  </v-sheet>
</template>

<script setup lang="ts">
import { ref, reactive, watch, computed } from 'vue';
import type { PropType } from 'vue';
import type { Project, SmartObjective } from '~/models/Project';
import ProjectPlannerDialog from '~/features/projects/components/dialogs/ProjectPlannerDialog.vue';
import WoopCard from '~/features/cognitive/components/WoopCard.vue';
import { summarizeSmartReality } from '~/features/projects/composables/useSmartReality';

const CRITERIA = [
  { field: 'specific', icon: '🎯', title: 'Específico' },
  { field: 'measurable', icon: '📊', title: 'Mensurável' },
  { field: 'achievable', icon: '✅', title: 'Atingível' },
  { field: 'relevant', icon: '💡', title: 'Relevante' },
  { field: 'temporal', icon: '⏰', title: 'Temporal' },
] as const;

function resolveProjectId(project: Partial<Project> | null): string {
  const value = project?._id ?? project?.id ?? '';
  return value ? String(value) : '';
}

const props = defineProps({
  project: { type: Object as PropType<Partial<Project> | null>, default: null },
  editing: { type: Boolean, default: false },
});

const emit = defineEmits<{
  'smart-objective-updated': [];
  'update-field': [field: string, value: unknown];
  'go-to': [chapter: 'riscos'];
}>();

const showPlannerDialog = ref(false);
const local = reactive<{ smartObjective: SmartObjective }>({ smartObjective: {} });

// Esforço que a meta exige × prazo (estimado ao gerar o SMART)
const reality = computed(() => summarizeSmartReality(props.project?.smartObjective));

// Sync fields when project changes
watch(
  () => props.project,
  (val) => {
    if (!val?.smartObjective) return;
    // mantém os campos calculados (esforço, prazos, riscos) ao editar os textos
    local.smartObjective = { ...val.smartObjective };
  },
  { immediate: true, deep: true },
);

function emitSmartField(field: string, value: unknown) {
  Object.assign(local.smartObjective, { [field]: value });
  emit('update-field', 'smartObjective', local.smartObjective);
}

function openPlannerDialog() {
  showPlannerDialog.value = true;
}
</script>

<style scoped>
.smart-spread {
  position: absolute;
  inset: 0;
  display: flex;
  gap: 1rem;
  height: auto;
  min-height: 0;
  padding: 0.5rem;
}

/* o livro justifica o texto das páginas; aqui abriria buracos entre as palavras */
.smart-spread :is(p, dd, dt, button) {
  text-align: left !important;
}

.page.smart-page {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  height: 100%;
  min-height: 0;
  padding: 0.8rem 0.9rem;
  overflow-y: auto;
  overflow-x: hidden;
  background: rgba(255, 255, 255, 0.9);
  border-radius: 8px;
  box-sizing: border-box;
}

/* nada estica nem encolhe (os campos do Vuetify cresceriam para preencher a folha) */
.page.smart-page > * {
  flex: 0 0 auto;
}

.page.smart-page > .ai-planning-prompt {
  flex: 1 0 auto;
}

.page-title {
  margin-bottom: 0 !important;
}

/* título com botão ao lado: a linha de baixo passa pela largura toda, como nas outras páginas */
.smart-head {
  border-bottom: 2px solid #d2b48c;
}

.smart-head .page-title {
  border-bottom: 0;
}

.smart-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.smart-summary {
  margin: 0;
  font-size: 0.95rem;
  line-height: 1.55;
  color: #2f1f10;
}

.smart-card,
.smart-reality {
  padding: 0.55rem 0.8rem;
  border: 1px solid rgba(110, 70, 30, 0.25);
  border-radius: 8px;
  background: rgba(255, 252, 244, 0.85);
}

.smart-reality {
  border-left: 6px solid var(--guild-wax-blue, #20579a);
}

.smart-reality.is-adjusted {
  border-left-color: var(--guild-wax-gold, #c9952b);
  background: rgba(201, 149, 43, 0.12);
}

.smart-card-title {
  margin: 0 0 0.2rem;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 0.95rem;
  font-weight: 400;
  color: #5a3416;
}

.smart-text {
  margin: 0;
  font-size: 0.86rem;
  line-height: 1.45;
  color: #3d2814;
}

.reality-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem 1.5rem;
  margin: 0;
}

.reality-list dt {
  font-size: 0.74rem;
  color: #6b4f3a;
}

.reality-list dd {
  margin: 0;
  font-size: 1rem;
  font-weight: 700;
  color: #3d2814;
}

.smart-note {
  margin: 0.35rem 0 0;
  font-size: 0.8rem;
  line-height: 1.4;
  color: #6b4f3a;
}

.smart-link {
  align-self: flex-start;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  font-size: 0.84rem;
  font-weight: 700;
  color: #7a4a16;
  cursor: pointer;
}

.smart-link:hover,
.smart-link:focus-visible {
  text-decoration: underline;
}

.ai-planning-prompt {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  min-height: 100%;
}

.ai-planning-prompt .prompt-text {
  max-width: 28rem;
  margin: 0;
  text-align: center !important;
  font-size: 0.92rem;
  color: #4a3520;
}

.prompt-emblem {
  font-size: 3rem;
}

.start-planning-btn {
  width: min(100%, 380px);
}
</style>
