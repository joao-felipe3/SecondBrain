<template>
  <section class="task-links" aria-labelledby="task-links-title">
    <h2 id="task-links-title" class="heading">🔗 Onde o trabalho acontece</h2>
    <p class="hint">
      O que você fizer nestes lugares pode virar uma sugestão de progresso. Nada muda na tarefa sem o seu
      ok, a não ser pelas regras que você ligar abaixo.
    </p>

    <p v-if="loadFailed" class="hint" role="alert">
      Não foi possível carregar os vínculos.
      <button type="button" class="link-btn" @click="load">Tentar de novo</button>
    </p>

    <template v-else-if="view">
      <div v-if="estimate" class="estimate">
        <div class="bar" aria-hidden="true">
          <span class="is-estimated" :style="{ width: `${estimate.estimated}%` }" />
          <span class="is-confirmed" :style="{ width: `${estimate.confirmed}%` }" />
        </div>
        <p class="hint">{{ estimate.text }}</p>
      </div>
      <ul v-if="view.links.length" class="list" aria-label="Vínculos da tarefa">
        <li v-for="link in view.links" :key="link.id" class="row">
          <span class="target" :title="linkText(link)">
            <span aria-hidden="true">{{ linkOption(link.kind).icon }}</span>
            <span>{{ linkText(link) }}</span>
            <small v-if="plans.has(link.id)">{{ plans.get(link.id) }}</small>
          </span>
          <button
            type="button"
            class="link-btn"
            :disabled="busy"
            :aria-label="`Remover vínculo ${linkText(link)}`"
            @click="remove(link)"
          >
            Remover
          </button>
        </li>
      </ul>

      <p v-if="hasRepo" class="hint">
        Para o GitHub reconhecer a tarefa, cite este código no commit ou no nome da branch:
        <code>{{ taskId }}</code>
        <button type="button" class="link-btn" @click="copyCode">
          {{ copied ? 'Copiado' : 'Copiar' }}
        </button>
      </p>

      <template v-if="view.suggestions.length">
        <h3 class="subheading">Sugestões</h3>
        <ul class="list" aria-label="Vínculos sugeridos">
          <li v-for="link in view.suggestions" :key="linkKey(link)" class="row is-suggestion">
            <span class="target">
              <span aria-hidden="true">{{ linkOption(link.kind).icon }}</span>
              <span>{{ linkText(link) }}</span>
              <small>{{ link.reason }}</small>
            </span>
            <button
              type="button"
              class="btn"
              :disabled="busy"
              :aria-label="`Vincular ${linkText(link)}`"
              @click="add(link)"
            >
              Vincular
            </button>
          </li>
        </ul>
      </template>

      <form class="add" @submit.prevent="submit">
        <select v-model="kind" class="field kind" aria-label="Tipo de vínculo">
          <option v-for="option in LINK_KIND_OPTIONS" :key="option.id" :value="option.id">
            {{ option.label }}
          </option>
        </select>
        <select v-if="kind === 'event'" v-model="value" class="field value" aria-label="Bloco da rotina">
          <option value="" disabled>
            {{ blocks.length ? 'Escolha um bloco' : 'Nenhum bloco na rotina' }}
          </option>
          <option v-for="block in blocks" :key="block.id" :value="block.id">{{ block.name }}</option>
        </select>
        <input
          v-else
          v-model="value"
          class="field value"
          type="text"
          maxlength="400"
          :placeholder="linkOption(kind).placeholder"
          :aria-label="linkOption(kind).label"
        />
        <input
          v-if="kind === 'repo'"
          v-model="branch"
          class="field branch"
          type="text"
          maxlength="200"
          placeholder="Branch (opcional)"
          aria-label="Branch (opcional)"
        />
        <button type="submit" class="btn" :disabled="busy || !value.trim()">Adicionar</button>
      </form>
      <p v-if="kind === 'document'" class="hint">
        O Guardião conta as palavras novas em arquivos .docx, .odt, .md, .txt e .tex deste computador.
        Documento na web fica só como referência.
      </p>
      <TaskSourceRules v-if="view.sources?.length" :task-id="taskId" :sources="view.sources" />
      <button type="button" class="link-btn ask" :disabled="busy" @click="askAi">
        {{ asking ? 'Pensando…' : '✨ Pedir sugestão à IA' }}
      </button>
      <p v-if="notice" class="hint" role="status">{{ notice }}</p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import TaskSourceRules from './TaskSourceRules.vue';
import { useApi } from '~/composables/api/useApi';
import { getUserId } from '~/composables/utils/userId';
import {
  LINK_KIND_OPTIONS,
  SUGGEST_PROBLEM,
  estimateOf,
  linkKey,
  linkOption,
  linkText,
  planText,
  type LinkKind,
  type LinkSuggestion,
  type LinkTarget,
  type LinkView,
  type TaskLinksView,
} from '~/features/progress/utils/taskLinks';

const props = defineProps<{ taskId: string }>();

const view = ref<TaskLinksView | null>(null);
const loadFailed = ref(false);
const busy = ref(false);
const asking = ref(false);
const notice = ref('');
const kind = ref<LinkKind>('folder');
const value = ref('');
const branch = ref('');
const blocks = ref<Array<{ id: string; name: string }>>([]);
let blocksLoaded = false;

const plans = computed(
  () => new Map((view.value?.plans ?? []).map((plan) => [plan.linkId, planText(plan)])),
);
const estimate = computed(() => estimateOf(view.value?.progress));
const copied = ref(false);
const hasRepo = computed(() => view.value?.links.some((link) => link.kind === 'repo') ?? false);
async function copyCode() {
  try {
    await navigator.clipboard.writeText(props.taskId);
    copied.value = true;
  } catch {
    notice.value = 'Não deu para copiar. Selecione o código e copie à mão.';
  }
}

async function load() {
  const taskId = props.taskId;
  loadFailed.value = false;
  const { data, error } = await useApi(`/progress/tasks/${taskId}/links`).get<TaskLinksView>();
  if (taskId !== props.taskId) return; // trocou de tarefa no meio
  loadFailed.value = Boolean(error);
  view.value = data;
}

watch(
  () => props.taskId,
  () => {
    view.value = null;
    notice.value = '';
    copied.value = false;
    value.value = '';
    branch.value = '';
    void load();
  },
  { immediate: true },
);

watch(kind, async (next) => {
  value.value = '';
  branch.value = '';
  if (next !== 'event' || blocksLoaded) return;
  const { data } = await useApi(`/routine/${getUserId()}`).get<Array<{ id: string; name: string }>>();
  if (!data) return;
  blocksLoaded = true;
  blocks.value = data;
});

/** Um pedido por vez. A resposta de uma tarefa que já saiu da tela é ignorada. */
async function run(job: (stillHere: () => boolean) => Promise<void>) {
  if (busy.value) return;
  const taskId = props.taskId;
  busy.value = true;
  notice.value = '';
  try {
    await job(() => taskId === props.taskId && view.value !== null);
  } finally {
    busy.value = false;
  }
}

async function add(target: Pick<LinkTarget, 'kind' | 'value' | 'branch'>): Promise<boolean> {
  let added = false;
  await run(async (stillHere) => {
    const { data, error } = await useApi(`/progress/tasks/${props.taskId}/links`).post<LinkView>({
      kind: target.kind,
      value: target.value,
      ...(target.branch ? { branch: target.branch } : {}),
    });
    if (!stillHere()) return;
    if (!data) {
      notice.value = error?.message || 'Não foi possível adicionar o vínculo.';
      return;
    }
    added = true;
    const key = linkKey(data);
    view.value = {
      ...view.value!,
      links: [...view.value!.links.filter((link) => link.id !== data.id), data],
      suggestions: view.value!.suggestions.filter((link) => linkKey(link) !== key),
    };
  });
  // o horário do bloco e as fontes da tarefa vêm do servidor
  if (added) await load();
  return added;
}

async function submit() {
  if (!(await add({ kind: kind.value, value: value.value.trim(), branch: branch.value.trim() }))) return;
  value.value = '';
  branch.value = '';
}

const remove = (link: LinkView) =>
  run(async (stillHere) => {
    const { error } = await useApi(`/progress/links/${link.id}`).remove();
    if (!stillHere()) return;
    // 404: já tinha saído por outra aba
    if (error && error.status !== 404) {
      notice.value = 'Não foi possível remover o vínculo.';
      return;
    }
    view.value = { ...view.value!, links: view.value!.links.filter((l) => l.id !== link.id) };
  });

const askAi = () =>
  run(async (stillHere) => {
    asking.value = true;
    const { data } = await useApi(`/progress/tasks/${props.taskId}/links/suggest`).post<
      { available: true; suggestions: LinkSuggestion[] } | { available: false; reason: string }
    >();
    asking.value = false;
    if (!stillHere()) return;
    if (!data?.available) {
      notice.value = SUGGEST_PROBLEM[data?.reason ?? 'ai-error'] ?? SUGGEST_PROBLEM['ai-error']!;
      return;
    }
    if (!data.suggestions.length) notice.value = 'Nenhum lugar conhecido combina com esta tarefa.';
    const picked = new Set(data.suggestions.map(linkKey));
    view.value = {
      ...view.value!,
      suggestions: [
        ...data.suggestions,
        ...view.value!.suggestions.filter((link) => !picked.has(linkKey(link))),
      ],
    };
  });
</script>

<style scoped>
.task-links {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.7rem 0.85rem;
  border: 1.5px solid rgba(92, 58, 30, 0.3);
  border-radius: 10px;
  background: rgba(248, 234, 202, 0.55);
  color: #2e1606;
}
.heading {
  margin: 0;
  font-size: 1rem;
}
.subheading {
  margin: 0;
  font-size: 0.85rem;
}
.hint {
  margin: 0;
  color: #5a3818;
  font-size: 0.8rem;
  line-height: 1.35;
}
.hint code {
  user-select: all;
  overflow-wrap: anywhere;
}
.list {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
  font-size: 0.88rem;
}
.row.is-suggestion {
  padding: 0.35rem 0.5rem;
  border: 1px dashed rgba(92, 58, 30, 0.5);
  border-radius: 8px;
}
.bar {
  position: relative;
  height: 8px;
  overflow: hidden;
  border-radius: 4px;
  background: rgba(92, 58, 30, 0.2);
}
.bar span {
  position: absolute;
  inset: 0 auto 0 0;
}
.is-estimated {
  background: repeating-linear-gradient(45deg, #b98a4a 0 4px, #dcbc86 4px 8px);
}
.is-confirmed {
  background: #5f7a3a;
}
.estimate .hint {
  margin-top: 0.3rem;
}
.target {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  column-gap: 0.4rem;
  min-width: 0;
  overflow-wrap: anywhere;
}
.target small {
  grid-column: 2;
  color: #5a3818;
  font-size: 0.75rem;
}
.add {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.field {
  min-width: 0;
  min-height: 34px;
  padding: 0 0.55rem;
  border: 1.5px solid rgba(92, 58, 30, 0.45);
  border-radius: 7px;
  background: #fdf5df;
  color: #2e1606;
  font: inherit;
  font-size: 0.85rem;
}
.field::placeholder {
  color: #7a5b3a;
}
select.field {
  appearance: auto;
}
.value {
  flex: 1 1 180px;
}
.branch {
  flex: 1 1 120px;
}
.btn {
  min-height: 34px;
  padding: 0 0.8rem;
  border: 1.5px solid #4e2204;
  border-radius: 7px;
  background: linear-gradient(180deg, #914712 0%, #6e3208 100%);
  color: #fdf2d8;
  font: inherit;
  font-size: 0.82rem;
  cursor: pointer;
}
.link-btn {
  padding: 0.3rem 0.2rem;
  border: 0;
  background: none;
  color: #6e3208;
  font: inherit;
  font-size: 0.82rem;
  text-decoration: underline;
  cursor: pointer;
}
.ask {
  align-self: flex-start;
}
.btn:disabled,
.link-btn:disabled {
  opacity: 0.55;
  cursor: default;
}
.btn:focus-visible,
.link-btn:focus-visible,
.field:focus-visible {
  outline: 2px solid #8b2615;
  outline-offset: 2px;
}
</style>
