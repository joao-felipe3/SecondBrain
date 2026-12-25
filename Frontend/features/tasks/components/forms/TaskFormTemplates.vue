<template>
  <!-- Modelos no formulário da tarefa: usar um (ao criar), salvar o que está preenchido, renomear e apagar -->
  <div class="tft">
    <label v-if="isCreate && usableTemplates.length" class="tft-field">
      <span>Usar modelo</span>
      <select
        class="tft-input"
        aria-label="Usar modelo"
        :value="''"
        @change="onPick(($event.target as HTMLSelectElement).value)"
      >
        <option value="">Escolha um modelo…</option>
        <option v-for="template in usableTemplates" :key="template._id" :value="template._id">
          {{ template.name }}{{ template.kind === 'habit' ? ' (hábito)' : '' }}
        </option>
      </select>
    </label>

    <div class="tft-save">
      <input
        v-model="templateName"
        class="tft-input"
        type="text"
        :maxlength="MAX_TEMPLATE_NAME"
        placeholder="Nome do modelo"
        aria-label="Nome do modelo"
        @keydown.enter.prevent="onSave"
      />
      <button type="button" class="tft-btn" @click="onSave">Salvar como modelo</button>
    </div>
    <p v-if="message" class="tft-message" role="status">{{ message }}</p>

    <template v-if="usableTemplates.length || managing">
      <button type="button" class="tft-link" :aria-expanded="managing" @click="managing = !managing">
        {{ managing ? 'Fechar modelos' : `Gerenciar modelos (${usableTemplates.length})` }}
      </button>
      <TemplatesManager v-if="managing" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { MAX_TEMPLATE_NAME, useTemplates } from '~/composables/useTemplates';
import TemplatesManager from '~/features/tasks/components/forms/TemplatesManager.vue';
import { taskToTemplateFields, templateToTaskPatch } from '~/composables/utils/templateFields';
import { useTaskDraft } from '~/features/tasks/composables/useTaskDraft';
import type { TaskLike } from '~/models/Task';
import type { Project } from '~/models/Project';

const props = defineProps<{
  task: TaskLike;
  projects?: Project[];
  /** Só ao criar uma tarefa nova faz sentido preencher com um modelo. */
  isCreate?: boolean;
}>();

const { edit } = useTaskDraft(() => props.task);
const { usableTemplates, ensureLoaded, save } = useTemplates();
const templateName = ref('');
const message = ref('');
const managing = ref(false);

onMounted(() => void ensureLoaded());

function onPick(id: string) {
  const template = usableTemplates.value.find((t) => t._id === id);
  if (!template) return;
  edit(templateToTaskPatch(template, props.projects ?? []));
  message.value = `Modelo “${template.name}” aplicado. Ajuste o que quiser.`;
}

async function onSave() {
  const result = taskToTemplateFields(props.task, props.projects ?? []);
  if (!result) {
    message.value = 'Dê um nome à tarefa antes de salvar o modelo.';
    return;
  }
  const failure = await save(templateName.value || result.fields.name, result.fields, result.kind);
  message.value = failure ?? 'Modelo salvo.';
  if (!failure) templateName.value = '';
}
</script>

<style scoped>
.tft {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-top: 0.4rem;
  padding-top: 0.6rem;
  border-top: 1px dashed rgba(62, 39, 35, 0.4);
  font-family: 'Irish Grover', cursive;
}

.tft-field {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  font-size: 0.85rem;
}

.tft-save {
  display: flex;
  gap: 0.5rem;
  align-items: center;
}

.tft-input {
  flex: 1;
  min-width: 0;
  min-height: 40px;
  padding: 0.3rem 0.6rem;
  border: 1px solid hsl(30, 40%, 55%);
  border-radius: 8px;
  background: hsl(38, 60%, 94%);
  color: #3e2723;
  font: inherit;
  font-size: 0.95rem;
}

.tft-btn {
  flex: none;
  min-height: 40px;
  padding: 0 0.9rem;
  border: 1px solid hsl(30, 45%, 30%);
  border-radius: 8px;
  background: linear-gradient(180deg, hsl(24, 35%, 26%), hsl(20, 40%, 16%));
  color: hsl(38, 65%, 86%);
  font: inherit;
  font-size: 0.9rem;
  cursor: pointer;
}

.tft-btn:hover {
  filter: brightness(1.15);
}

.tft-link {
  align-self: flex-start;
  min-height: 40px;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  font-size: 0.9rem;
  text-decoration: underline;
  cursor: pointer;
}

.tft-message {
  margin: 0;
  font-size: 0.85rem;
  font-style: italic;
}
</style>
