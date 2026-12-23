<template>
  <section class="techniques" aria-label="Técnicas">
    <div class="block">
      <h4>Quando eu travo, eu faço</h4>
      <p class="hint">Suas técnicas. As que combinam com uma tarefa aparecem no WOOP dela.</p>
      <ul v-if="items.length">
        <li v-for="item in items" :key="item.id" class="card">
          <form v-if="editing === item.id" class="form" @submit.prevent="save(item.id)">
            <label>Quando <input v-model="when" maxlength="120" required minlength="3" /></label>
            <label>eu <input v-model="action" maxlength="240" required minlength="3" /></label>
            <div class="actions">
              <button type="submit" class="btn" :disabled="busy">Guardar</button>
              <button type="button" class="link" @click="reset">Cancelar</button>
            </div>
          </form>
          <template v-else>
            <p>{{ techniqueText(item) }}</p>
            <span v-if="tagOf(item)" class="hint">Em tarefas com “{{ tagOf(item) }}”</span>
            <div class="actions">
              <button type="button" class="link" :disabled="busy" @click="edit(item)">Mudar</button>
              <button type="button" class="link" :disabled="busy" @click="remove(item)">Apagar</button>
            </div>
          </template>
        </li>
      </ul>
      <form v-if="adding" class="form card" @submit.prevent="save(null)">
        <label>
          Quando
          <input
            v-model="when"
            maxlength="120"
            required
            minlength="3"
            placeholder="eu travar no começo"
          />
        </label>
        <label>
          eu
          <input
            v-model="action"
            maxlength="240"
            required
            minlength="3"
            placeholder="faço um rascunho feio"
          />
        </label>
        <label>
          Só em tarefas com a etiqueta (opcional)
          <input v-model="tag" maxlength="60" />
        </label>
        <div class="actions">
          <button type="submit" class="btn" :disabled="busy">Guardar</button>
          <button type="button" class="link" @click="reset">Cancelar</button>
        </div>
      </form>
      <div v-else-if="!editing" class="actions">
        <button type="button" class="btn" @click="adding = true">Escrever uma</button>
        <button
          v-for="starter in unused"
          :key="starter.name"
          type="button"
          class="link"
          :disabled="busy"
          @click="add(starter)"
        >
          + {{ starter.name }}
        </button>
      </div>
      <p v-if="failed" class="hint" role="status">Não foi possível ler ou guardar agora.</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useApi, type ApiResult } from '~/composables/api/useApi';
import { STARTERS, techniqueText, type TechniqueView } from '~/features/mirror/utils/techniques';

/** `refresh` muda quando um padrão vira técnica. */
const props = defineProps<{ refresh?: number }>();

const items = ref<TechniqueView[]>([]);
const busy = ref(false);
const failed = ref(false);
const adding = ref(false);
const editing = ref<string | null>(null);
const when = ref('');
const action = ref('');
const tag = ref('');
const unused = computed(() =>
  STARTERS.filter((starter) => !items.value.some((item) => item.when === starter.when)),
);

/** O id de um projeto faz as vezes de etiqueta, mas não diz nada a quem lê. */
const tagOf = ({ context }: TechniqueView): string | null =>
  context?.type === 'tag' && !context.value?.startsWith('project:') ? context.value : null;

async function load() {
  const { data, error } = await useApi('/mirror/techniques').get<TechniqueView[]>();
  failed.value = !!error;
  if (Array.isArray(data)) items.value = data;
}

function reset() {
  adding.value = false;
  editing.value = null;
  when.value = '';
  action.value = '';
  tag.value = '';
}

function edit(item: TechniqueView) {
  reset();
  editing.value = item.id;
  when.value = item.when;
  action.value = item.action;
}

/** Devolve se deu certo; se deu, a lista volta do servidor. */
async function send(request: Promise<ApiResult>): Promise<boolean> {
  busy.value = true;
  const { error } = await request;
  if (error) failed.value = true;
  else await load();
  busy.value = false;
  return !error;
}

async function save(id: string | null) {
  const body = { when: when.value, action: action.value };
  const saved = id
    ? await send(useApi(`/mirror/techniques/${id}`).patch(body))
    : await send(useApi('/mirror/techniques').post({ ...body, tag: tag.value || undefined }));
  if (saved) reset();
}

const add = (starter: (typeof STARTERS)[number]) =>
  send(useApi('/mirror/techniques').post({ when: starter.when, action: starter.action }));
const remove = (item: TechniqueView) => send(useApi(`/mirror/techniques/${item.id}`).remove());

onMounted(load);
watch(() => props.refresh, load);
</script>

<style scoped src="./mirrorPanel.css"></style>
<style scoped>
.form {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}
.form label {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  font-size: 0.82rem;
}
.form input {
  min-height: 2.1rem;
  padding: 0.25rem 0.5rem;
  border: 1px solid rgba(74, 42, 12, 0.5);
  border-radius: 6px;
  background: rgba(255, 250, 232, 0.9);
  color: inherit;
  font: inherit;
  font-size: 0.95rem;
}
</style>
