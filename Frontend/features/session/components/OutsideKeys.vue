<template>
  <div class="devices">
    <h3 class="devices-heading">Acesso de fora do app</h3>
    <p class="devices-hint">
      Uma chave deixa outro programa entrar sem a sua senha, e só no que ela permite. Cancelar uma não
      mexe nas outras.
    </p>

    <div v-if="created" class="devices-secret" role="status">
      <strong>Chave "{{ created.name }}"</strong>
      <p v-if="created.kind === 'claude'">
        Ela só aparece agora. No terminal, com o Claude Code instalado, cole este comando:
      </p>
      <p v-else>Ela só aparece agora. Cole na janela do Guardião, em Captura rápida.</p>
      <input
        :value="secret"
        readonly
        :aria-label="created.kind === 'claude' ? 'Comando com a chave' : 'Chave'"
        @focus="($event.target as HTMLInputElement).select()"
      />
      <div class="devices-actions">
        <button type="button" @click="copy">{{ copied ? 'Copiado' : 'Copiar' }}</button>
        <button type="button" @click="created = null">Já colei</button>
      </div>
    </div>

    <ul v-if="keys.length" class="devices-list">
      <li v-for="key in keys" :key="key.id">
        <span>
          <strong>{{ key.name }}</strong>
          <small>{{ KINDS[key.kind].title }}. {{ lastUse(key) }}</small>
          <label v-if="key.kind === 'claude' && !key.expired" class="reading">
            <input
              type="checkbox"
              :checked="key.readNotes"
              :disabled="busy"
              @change="setReading(key, $event.target as HTMLInputElement)"
            />
            Pode ler as notas (as particulares, nunca)
          </label>
        </span>
        <button
          type="button"
          :disabled="busy"
          :aria-label="`Cancelar a chave ${key.name}`"
          @click="revoke(key)"
        >
          Cancelar chave
        </button>
      </li>
    </ul>

    <form class="devices-add" @submit.prevent="create">
      <select v-model="kind" aria-label="Para que serve a chave">
        <option v-for="(text, id) in KINDS" :key="id" :value="id">{{ text.title }}</option>
      </select>
      <input
        v-model="name"
        type="text"
        maxlength="60"
        placeholder="ex.: Notebook"
        aria-label="Nome da chave"
      />
      <button type="submit" :disabled="busy || !name.trim()">Criar chave</button>
    </form>
    <p class="devices-hint">{{ KINDS[kind].what }}</p>
    <p v-if="error" class="devices-error" role="alert">{{ error }}</p>
  </div>
</template>

<script setup lang="ts">
// As chaves de fora (Fase 17B, Fatia 8, ADR-040).
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { apiErrorMessage, apiRequest, apiUrl } from '~/composables/api/http';
import { askConfirm } from '~/composables/ui/useConfirm';

type Kind = 'capture' | 'claude';
interface OutsideKey {
  id: string;
  kind: Kind;
  name: string;
  readNotes: boolean;
  expired: boolean;
  lastUsedAt?: string;
}

const KINDS: Record<Kind, { title: string; what: string }> = {
  capture: {
    title: 'Captura rápida',
    what: 'Só põe pensamentos na Descarga. Não lê nada.',
  },
  claude: {
    title: 'Claude',
    what:
      'O Claude consulta e cria tarefas, projetos, notas e itens da Descarga, edita tarefas e projetos, e apaga ' +
      'tarefas (que vão para a lixeira). Na Academia, cria trilhas, resumos e flashcards. O que ele consulta vai para a Anthropic, como numa conversa. Ler as notas começa desligado.',
  },
};

const props = defineProps<{ active: boolean }>();

const keys = ref<OutsideKey[]>([]);
const created = ref<(OutsideKey & { token: string }) | null>(null);
const copied = ref(false);
const kind = ref<Kind>('capture');
const name = ref('');
const busy = ref(false);
const error = ref('');

const secret = computed(() => {
  if (created.value?.kind !== 'claude') return created.value?.token ?? '';
  const address = new URL(apiUrl('/mcp'), window.location.origin).href;
  return `claude mcp add --scope user --transport http secondbrain ${address} --header "Authorization: Bearer ${created.value.token}"`;
});

const load = async () => {
  keys.value = await apiRequest<OutsideKey[]>('/auth/keys');
};

async function attempt(action: () => Promise<void>, failure: string) {
  busy.value = true;
  error.value = '';
  try {
    await action();
  } catch (cause) {
    error.value = apiErrorMessage(cause, failure);
  } finally {
    busy.value = false;
  }
}

const create = () =>
  attempt(async () => {
    created.value = await apiRequest('/auth/keys', {
      method: 'POST',
      body: { kind: kind.value, name: name.value.trim() },
    });
    copied.value = false;
    name.value = '';
    await load();
  }, 'Não foi possível criar a chave. Tente de novo.');

async function setReading(key: OutsideKey, box: HTMLInputElement) {
  const readNotes = box.checked;
  await attempt(async () => {
    await apiRequest(`/auth/keys/${key.id}`, { method: 'PATCH', body: { readNotes } });
    await load();
  }, 'Não foi possível mudar. Tente de novo.');
  // se falhou, a caixa volta a dizer o que vale no servidor
  box.checked = keys.value.find(({ id }) => id === key.id)?.readNotes ?? false;
}

async function revoke(key: OutsideKey) {
  const sure = await askConfirm({
    title: `Cancelar a chave ${key.name}?`,
    message: 'Quem usa esta chave perde o acesso na hora. As outras continuam valendo.',
    confirmText: 'Cancelar chave',
    cancelText: 'Voltar',
    danger: true,
  });
  if (!sure) return;
  await attempt(async () => {
    await apiRequest(`/auth/keys/${key.id}`, { method: 'DELETE' });
    if (created.value?.id === key.id) created.value = null;
    await load();
  }, 'Não foi possível cancelar. Tente de novo.');
}

async function copy() {
  try {
    await navigator.clipboard.writeText(secret.value);
    copied.value = true;
  } catch {
    error.value = 'Não deu para copiar. Selecione o texto e copie à mão.';
  }
}

function lastUse({ expired, lastUsedAt }: OutsideKey) {
  if (expired) return 'Deixou de valer quando o servidor passou a pedir senha: crie outra.';
  if (!lastUsedAt) return 'Ainda não usada';
  const when = new Date(lastUsedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  return `Último uso: ${when}`;
}

watch(
  () => props.active,
  async (active) => {
    if (active) await attempt(load, 'Não foi possível carregar as chaves.');
    // fora da tela, o segredo não fica guardado
    else created.value = null;
  },
  { immediate: true },
);
onBeforeUnmount(() => (created.value = null));
</script>

<style scoped src="./credentials.css"></style>
<style scoped>
.reading {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  min-height: 32px;
  font-size: 0.85rem;
  cursor: pointer;
}
.devices select {
  min-height: 32px;
  padding: 4px 8px;
  background: rgba(255, 252, 242, 0.85);
  border: 1px solid rgba(106, 69, 32, 0.45);
  border-radius: 6px;
  color: #35190a;
}
</style>
