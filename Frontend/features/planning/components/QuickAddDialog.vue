<template>
  <!-- Tarefa rápida: uma frase vira tarefa. A tecla N abre de qualquer sala -->
  <v-dialog :model-value="isOpen" max-width="640" @update:model-value="onToggle">
    <v-card v-if="isOpen" class="qa-card" role="dialog" aria-label="Nova tarefa rápida">
      <!-- 1. a frase -->
      <form v-if="!draft" class="qa-form" @submit.prevent="onSubmit(false)">
        <div class="qa-head">
          <span class="qa-icon" aria-hidden="true">✒️</span>
          <input
            ref="inputRef"
            v-model="text"
            class="qa-input"
            type="text"
            autocomplete="off"
            spellcheck="false"
            :disabled="phase === 'thinking'"
            placeholder="Ex.: estudar chinês amanhã !alta #ingles 2p"
            aria-label="Nova tarefa"
            @keydown.ctrl.enter.prevent="onSubmit(true)"
            @keydown.meta.enter.prevent="onSubmit(true)"
          />
          <button
            type="button"
            class="qa-ai"
            :disabled="!canSubmit"
            title="Interpretar com IA (Ctrl+Enter)"
            aria-label="Interpretar com IA"
            @click="onSubmit(true)"
          >
            ✨
          </button>
        </div>

        <div v-if="usableTemplates.length" class="qa-templates">
          <select
            class="qa-input qa-input--box"
            aria-label="Usar modelo"
            :value="''"
            @change="onPickTemplate(($event.target as HTMLSelectElement).value)"
          >
            <option value="">Usar um modelo…</option>
            <option v-for="template in usableTemplates" :key="template._id" :value="template._id">
              {{ template.name }}{{ template.kind === 'habit' ? ' (hábito)' : '' }}
            </option>
          </select>
          <button type="button" class="qa-link" :aria-expanded="managing" @click="managing = !managing">
            {{ managing ? 'Fechar' : 'Gerenciar' }}
          </button>
        </div>
        <TemplatesManager v-if="managing" class="qa-manager" />

        <ul v-if="parsed.recognized.length" class="qa-chips" aria-label="O que foi reconhecido">
          <li
            v-for="item in parsed.recognized"
            :key="item.field"
            class="qa-chip"
            :data-field="item.field"
          >
            {{ item.label }}
          </li>
        </ul>

        <p v-if="phase === 'thinking'" class="qa-note" role="status">Consultando a IA…</p>
        <p v-else-if="error" class="qa-error" role="alert">{{ error }}</p>
        <p v-else class="qa-hint">
          Enter cria · Ctrl+Enter pede a IA · prazo (amanhã, sexta, dia 15), <b>!alta</b>,
          <b>#projeto</b>, <b>2p</b>, <b>toda segunda</b> (hábito), <b>+passo +passo</b> (checklist, no
          fim), <b>;</b>
          separa várias tarefas
        </p>

        <div class="qa-actions">
          <button type="button" class="qa-btn" @click="close">Fechar</button>
          <button type="submit" class="qa-btn qa-btn--main" :disabled="!canSubmit">Criar</button>
        </div>
      </form>

      <!-- 2. o rascunho para conferir -->
      <form v-else class="qa-form qa-draft" @submit.prevent="onConfirm">
        <p v-if="queueInfo" class="qa-queue" role="status">
          Tarefa {{ queueInfo.index }} de {{ queueInfo.total }}: confira e crie uma de cada vez.
        </p>
        <p v-if="draft.aiNote" class="qa-note" role="status">{{ draft.aiNote }}</p>
        <p v-else-if="draft.aiFields.length" class="qa-note" role="status">
          ✨ A IA preencheu os campos marcados. Confira antes de criar.
        </p>

        <label class="qa-field" :class="{ 'is-ai': isAi('name') }">
          <span>Nome</span>
          <input v-model="draft.name" class="qa-input qa-input--box" type="text" aria-label="Nome" />
        </label>

        <div class="qa-grid">
          <label class="qa-field" :class="{ 'is-ai': isAi('deadline') }">
            <span>Prazo</span>
            <input
              v-model="draft.deadline"
              class="qa-input qa-input--box"
              type="date"
              aria-label="Prazo"
            />
          </label>
          <label class="qa-field" :class="{ 'is-ai': isAi('priority') }">
            <span>Prioridade</span>
            <select
              v-model.number="draft.priority"
              class="qa-input qa-input--box"
              aria-label="Prioridade"
            >
              <option :value="1">Baixa</option>
              <option :value="2">Média</option>
              <option :value="3">Alta</option>
              <option :value="4">Urgente</option>
            </select>
          </label>
          <label class="qa-field" :class="{ 'is-ai': isAi('pomodoros') }">
            <span>Pomodoros</span>
            <input
              v-model.number="draft.pomodoros"
              class="qa-input qa-input--box"
              type="number"
              min="1"
              max="12"
              aria-label="Pomodoros"
            />
          </label>
          <label class="qa-field" :class="{ 'is-ai': isAi('project') }">
            <span>Projeto</span>
            <select v-model="draft.projectId" class="qa-input qa-input--box" aria-label="Projeto">
              <option :value="null">Nenhum</option>
              <option v-for="project in projects" :key="project._id" :value="project._id">
                {{ project.name }}
              </option>
            </select>
          </label>
        </div>

        <div class="qa-field" :class="{ 'is-ai': isAi('checklist') }">
          <span class="qa-steps-head">
            Checklist
            <button
              type="button"
              class="qa-link"
              :disabled="suggesting || !draft.name.trim()"
              @click="suggestSteps"
            >
              {{ suggesting ? 'Pensando…' : '✨ Sugerir passos' }}
            </button>
          </span>
          <ul v-if="draft.checklist.length" class="qa-steps">
            <li v-for="(_, index) in draft.checklist" :key="index" class="qa-step">
              <input
                v-model="draft.checklist[index]"
                class="qa-input qa-input--box"
                type="text"
                maxlength="80"
                :aria-label="`Passo ${index + 1}`"
              />
              <button
                type="button"
                class="qa-step-remove"
                :aria-label="`Remover o passo ${index + 1}`"
                @click="draft.checklist.splice(index, 1)"
              >
                ✕
              </button>
            </li>
          </ul>
          <input
            v-model="newStep"
            class="qa-input qa-input--box"
            type="text"
            maxlength="80"
            placeholder="Adicionar um passo e apertar Enter"
            aria-label="Novo passo"
            @keydown.enter.prevent="addStep"
          />
        </div>

        <ul v-if="draft.reasons.length" class="qa-reasons" aria-label="Por que a IA entendeu assim">
          <li v-for="reason in draft.reasons" :key="reason">{{ reason }}</li>
        </ul>

        <p v-if="draft.habit" class="qa-note" role="status">
          🔁 Vai ser criada como hábito ({{ habitRuleLabel }}).
        </p>

        <div class="qa-save-template">
          <input
            v-model="templateName"
            class="qa-input qa-input--box"
            type="text"
            :maxlength="MAX_TEMPLATE_NAME"
            placeholder="Nome do modelo"
            aria-label="Nome do modelo"
            @keydown.enter.prevent="onSaveTemplate"
          />
          <button type="button" class="qa-btn" @click="onSaveTemplate">Salvar como modelo</button>
        </div>
        <p v-if="templateMessage" class="qa-note" role="status">{{ templateMessage }}</p>

        <p v-if="error" class="qa-error" role="alert">{{ error }}</p>

        <div class="qa-actions">
          <button type="button" class="qa-btn" @click="cancelDraft">Voltar</button>
          <button v-if="queueInfo" type="button" class="qa-btn" @click="onSkip">Pular esta</button>
          <button type="submit" class="qa-btn qa-btn--main" :disabled="phase === 'creating'">
            {{ queueInfo && queueInfo.index < queueInfo.total ? 'Criar e próxima' : 'Criar tarefa' }}
          </button>
        </div>
      </form>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useProjectStore } from '~/stores/project';
import { useQuickAdd, type DraftField } from '~/composables/useQuickAdd';
import { MAX_TEMPLATE_NAME, useTemplates } from '~/composables/useTemplates';
import TemplatesManager from '~/features/planning/components/TemplatesManager.vue';
import { habitRuleLabel as ruleLabel } from '~/composables/utils/templateFields';
import { MAX_QUICK_CHECKLIST } from '~/composables/utils/quickAddParser';
import {
  closeQuickAdd,
  handleQuickAddShortcut,
  useQuickAddDialog,
} from '~/composables/ui/useQuickAddDialog';

const projectStore = useProjectStore();
const { isOpen, defaultProjectId } = useQuickAddDialog();
const projects = computed(() => projectStore.projects as Array<{ _id: string; name: string }>);

const {
  text,
  phase,
  draft,
  error,
  parsed,
  canSubmit,
  submit,
  confirm,
  cancelDraft,
  reset,
  applyTemplate,
  draftAsTemplate,
  draftTemplateKind,
  queueInfo,
  skipDraft,
  suggesting,
  suggestSteps,
} = useQuickAdd({
  getProjects: () => projects.value,
  getDefaultProjectId: () => defaultProjectId.value,
});

const { usableTemplates, ensureLoaded, save } = useTemplates();
const managing = ref(false);
const habitRuleLabel = computed(() => ruleLabel(draft.value?.habit?.recurringRule));
const templateName = ref('');
const newStep = ref('');
function addStep() {
  const step = newStep.value.trim();
  if (!step || !draft.value || draft.value.checklist.length >= MAX_QUICK_CHECKLIST) return;
  if (!draft.value.checklist.includes(step)) draft.value.checklist.push(step);
  newStep.value = '';
}
const templateMessage = ref('');

const inputRef = ref<HTMLInputElement | null>(null);
const isAi = (field: DraftField) => draft.value?.aiFields.includes(field) ?? false;
const close = () => closeQuickAdd();

watch(isOpen, async (open) => {
  if (open) {
    void projectStore.loadProjects();
    void ensureLoaded();
    await nextTick();
    inputRef.value?.focus();
  } else {
    reset();
    managing.value = false;
    newStep.value = '';
    templateName.value = '';
    templateMessage.value = '';
  }
});

const onToggle = (open: boolean) => {
  if (!open) close();
};

function onPickTemplate(id: string) {
  const template = usableTemplates.value.find((t) => t._id === id);
  if (template) applyTemplate(template.fields, template.kind === 'habit' ? 'habit' : 'task');
}

async function onSaveTemplate() {
  const fields = draftAsTemplate();
  if (!fields) {
    templateMessage.value = 'Dê um nome à tarefa antes de salvar o modelo.';
    return;
  }
  const failure = await save(templateName.value, fields, draftTemplateKind());
  templateMessage.value = failure ?? 'Modelo salvo.';
  if (!failure) templateName.value = '';
}

async function onSubmit(forceAi: boolean) {
  if (await submit(forceAi)) close();
}

async function onSkip() {
  if (skipDraft()) close();
}

async function onConfirm() {
  if (await confirm()) close();
}

onMounted(() => window.addEventListener('keydown', handleQuickAddShortcut));
onBeforeUnmount(() => window.removeEventListener('keydown', handleQuickAddShortcut));
</script>

<style scoped>
.qa-card {
  background: hsl(38, 45%, 92%);
  color: #3d2814;
}

.qa-form {
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
  padding: 1rem 1.1rem 1.1rem;
}

.qa-head {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  border-bottom: 2px solid hsl(30, 40%, 70%);
  padding-bottom: 0.5rem;
}

.qa-input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: 0;
  background: transparent;
  color: inherit;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.05rem;
}

.qa-input::placeholder {
  color: hsl(30, 25%, 45%);
}

.qa-input--box {
  width: 100%;
  padding: 0.4rem 0.6rem;
  border-radius: 8px;
  border: 1px solid hsl(30, 40%, 60%);
  background: hsl(38, 60%, 96%);
  font-family: inherit;
  font-size: 0.95rem;
}

.qa-ai {
  flex: none;
  width: 40px;
  height: 40px;
  border-radius: 10px;
  border: 1px solid hsl(30, 45%, 40%);
  background: linear-gradient(180deg, hsl(42, 70%, 70%), hsl(36, 60%, 55%));
  cursor: pointer;
  font-size: 1.1rem;
}

.qa-ai:disabled {
  opacity: 0.45;
  cursor: default;
}

.qa-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.qa-chip {
  padding: 0.15rem 0.6rem;
  border-radius: 999px;
  background: hsl(38, 60%, 82%);
  border: 1px solid hsl(30, 45%, 40%);
  font-size: 0.82rem;
}

.qa-hint,
.qa-note,
.qa-error {
  margin: 0;
  font-size: 0.85rem;
}

.qa-hint {
  color: hsl(30, 30%, 38%);
}

.qa-error {
  color: hsl(355, 60%, 32%);
}

.qa-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.6rem;
}

.qa-field {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  font-size: 0.78rem;
  font-weight: 600;
}

/* o que a IA preencheu fica com um filete dourado */
.qa-field.is-ai .qa-input--box,
.qa-field.is-ai.qa-steps {
  border-color: hsl(42, 80%, 45%);
  box-shadow: 0 0 0 2px hsla(42, 80%, 55%, 0.35);
}

.qa-reasons {
  margin: 0;
  padding-left: 1.1rem;
  font-size: 0.85rem;
  font-weight: 400;
}

.qa-steps {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  margin: 0 0 0.4rem;
  padding: 0;
  list-style: none;
}

.qa-step {
  display: flex;
  align-items: center;
  gap: 0.4rem;
}

.qa-step-remove {
  flex: none;
  width: 28px;
  height: 28px;
  border: 1px solid hsl(30, 40%, 60%);
  border-radius: 50%;
  background: hsl(38, 60%, 90%);
  color: hsl(355, 55%, 38%);
  cursor: pointer;
}

.qa-step-remove:hover {
  background: hsl(355, 60%, 90%);
}

.qa-reasons {
  color: hsl(30, 30%, 38%);
}

.qa-templates,
.qa-save-template {
  display: flex;
  gap: 0.5rem;
  align-items: center;
}

.qa-link {
  flex: none;
  border: 0;
  background: none;
  font: inherit;
  font-size: 0.9rem;
  color: inherit;
  text-decoration: underline;
  cursor: pointer;
}

.qa-queue {
  margin: 0;
  padding: 0.35rem 0.6rem;
  border-radius: 8px;
  background: hsl(42, 70%, 85%);
  border: 1px solid hsl(36, 60%, 55%);
  font-size: 0.88rem;
}

.qa-steps-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.qa-link:disabled {
  opacity: 0.5;
  cursor: default;
}

.qa-manager {
  margin-top: -0.2rem;
}

.qa-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}

.qa-btn {
  height: 38px;
  padding: 0 1rem;
  border-radius: 10px;
  border: 1px solid hsl(30, 45%, 40%);
  background: hsl(38, 50%, 85%);
  color: inherit;
  cursor: pointer;
}

.qa-btn--main {
  background: linear-gradient(180deg, hsl(24, 35%, 26%), hsl(20, 40%, 16%));
  color: hsl(38, 65%, 86%);
}

.qa-btn:disabled {
  opacity: 0.5;
  cursor: default;
}

@media (max-width: 520px) {
  .qa-grid {
    grid-template-columns: 1fr;
  }
}

/* celular: alvos de toque de 44 px */
@media (max-width: 600px) {
  .qa-input--box,
  .qa-btn,
  .qa-step-remove {
    min-height: 44px;
  }

  .qa-step-remove {
    width: 44px;
  }
}
</style>
