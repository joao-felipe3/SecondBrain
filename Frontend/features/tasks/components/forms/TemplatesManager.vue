<template>
  <!-- Gerenciar modelos: renomear e apagar, escritos à tinta como o resto -->
  <section class="tm" aria-label="Modelos salvos">
    <p v-if="!templates.length" class="tm-empty">Nenhum modelo salvo ainda.</p>
    <ul v-else class="tm-list">
      <li v-for="template in templates" :key="template._id" class="tm-item">
        <template v-if="editingId === template._id">
          <input
            v-model="draftName"
            class="tm-input"
            type="text"
            :maxlength="MAX_TEMPLATE_NAME"
            :aria-label="`Novo nome de ${template.name}`"
            @keydown.enter.prevent="commit(template._id)"
            @keydown.esc.prevent="editingId = null"
          />
          <button type="button" class="tm-btn" @click="commit(template._id)">Salvar</button>
          <button type="button" class="tm-link" @click="editingId = null">Cancelar</button>
        </template>
        <template v-else>
          <span class="tm-name">{{ template.name }}</span>
          <span v-if="template.kind === 'habit'" class="tm-tag">hábito</span>
          <button
            type="button"
            class="tm-link"
            :aria-label="`Renomear ${template.name}`"
            @click="start(template)"
          >
            Renomear
          </button>
          <button
            type="button"
            class="tm-link tm-link--danger"
            :aria-label="`Apagar ${template.name}`"
            @click="onRemove(template)"
          >
            Apagar
          </button>
        </template>
      </li>
    </ul>
    <p v-if="message" class="tm-message" role="status">{{ message }}</p>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { MAX_TEMPLATE_NAME, useTemplates, type TaskTemplate } from '~/composables/useTemplates';
import { askConfirm } from '~/composables/ui/useConfirm';

const { usableTemplates: templates, ensureLoaded, rename, remove } = useTemplates();

const editingId = ref<string | null>(null);
const draftName = ref('');
const message = ref('');

onMounted(() => void ensureLoaded());

function start(template: TaskTemplate) {
  editingId.value = template._id;
  draftName.value = template.name;
  message.value = '';
}

async function commit(id: string) {
  const failure = await rename(id, draftName.value);
  message.value = failure ?? '';
  if (!failure) editingId.value = null;
}

async function onRemove(template: TaskTemplate) {
  const ok = await askConfirm({
    title: 'Apagar o modelo?',
    message: `“${template.name}” será apagado. As tarefas já criadas com ele não mudam.`,
    confirmText: 'Apagar',
    danger: true,
  });
  if (!ok) return;
  const failure = await remove(template._id);
  message.value = failure ?? '';
}
</script>

<style scoped>
.tm {
  padding: 0.6rem 0.8rem;
  border: 1px solid hsl(30, 40%, 60%);
  border-radius: 8px;
  background: hsl(38, 60%, 96%);
}

.tm-empty,
.tm-message {
  margin: 0;
  font-size: 0.85rem;
  font-style: italic;
  color: hsl(30, 30%, 38%);
}

.tm-list {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.tm-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
}

.tm-name {
  flex: 1 1 8rem;
  font-weight: 600;
}

.tm-tag {
  padding: 0 0.5rem;
  border: 1px solid hsl(30, 45%, 55%);
  border-radius: 999px;
  background: hsl(38, 60%, 82%);
  font-size: 0.75rem;
}

.tm-input {
  flex: 1 1 8rem;
  min-height: 36px;
  padding: 0.3rem 0.5rem;
  border: 1px solid hsl(30, 40%, 60%);
  border-radius: 8px;
  background: #fff;
  font: inherit;
}

.tm-btn {
  height: 36px;
  padding: 0 0.8rem;
  border: 1px solid hsl(30, 45%, 40%);
  border-radius: 8px;
  background: linear-gradient(180deg, hsl(24, 35%, 26%), hsl(20, 40%, 16%));
  color: hsl(38, 65%, 86%);
  cursor: pointer;
}

.tm-link {
  border: 0;
  background: none;
  font: inherit;
  font-size: 0.85rem;
  color: inherit;
  text-decoration: underline;
  cursor: pointer;
}

.tm-link--danger {
  color: hsl(355, 55%, 38%);
}

/* no celular o nome fica com a linha inteira e as ações vão juntas para a de baixo, altas o bastante para o dedo */
@media (max-width: 768px) {
  .tm-item {
    gap: 0 1rem;
  }

  .tm-item + .tm-item {
    padding-top: 0.5rem;
    border-top: 1px dashed hsl(30, 40%, 70%);
  }

  .tm-name,
  .tm-input {
    flex-basis: 100%;
  }

  .tm-input {
    margin-bottom: 0.4rem;
  }

  .tm-link {
    min-height: 40px;
  }
}
</style>
