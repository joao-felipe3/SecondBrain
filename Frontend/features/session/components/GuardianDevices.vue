<template>
  <!-- sem exigência de sessão, o Guardião conecta sozinho e não há o que mostrar -->
  <div v-if="visible" class="devices">
    <h3 class="devices-heading">Computadores com o Guardião</h3>
    <p class="devices-hint">
      O servidor pede senha, então cada computador precisa de uma credencial. Ela só abre o que o
      Guardião usa, nunca as suas tarefas e notas.
    </p>

    <div v-if="created" class="devices-secret" role="status">
      <strong>Credencial de {{ created.name }}</strong>
      <p>Ela só aparece agora. Cole na janela do Guardião, em Conexão.</p>
      <input
        :value="created.token"
        readonly
        aria-label="Credencial"
        @focus="($event.target as HTMLInputElement).select()"
      />
      <div class="devices-actions">
        <button type="button" @click="copy">{{ copied ? 'Copiada' : 'Copiar' }}</button>
        <button type="button" @click="created = null">Já colei</button>
      </div>
    </div>

    <ul v-if="devices.length" class="devices-list">
      <li v-for="device in devices" :key="device.id">
        <span>
          <strong>{{ device.name }}</strong>
          <small>{{ lastUse(device) }}</small>
        </span>
        <button
          type="button"
          :disabled="busy"
          :aria-label="`Cancelar o acesso de ${device.name}`"
          @click="revoke(device)"
        >
          Cancelar acesso
        </button>
      </li>
    </ul>

    <form class="devices-add" @submit.prevent="create">
      <input
        v-model="name"
        type="text"
        maxlength="60"
        placeholder="ex.: PC da sala"
        aria-label="Nome do computador"
      />
      <button type="submit" :disabled="busy || !name.trim()">Criar credencial</button>
    </form>
    <p v-if="error" class="devices-error" role="alert">{{ error }}</p>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';
import { apiErrorMessage, apiRequest } from '~/composables/api/http';
import { askConfirm } from '~/composables/ui/useConfirm';
import { useSession } from '~/composables/useSession';

interface Device {
  id: string;
  name: string;
  createdAt?: string;
  lastUsedAt?: string;
}

const props = defineProps<{ active: boolean }>();

const visible = ref(false);
const devices = ref<Device[]>([]);
const created = ref<(Device & { token: string }) | null>(null);
const copied = ref(false);
const name = ref('');
const busy = ref(false);
const error = ref('');
const { status } = useSession();

const load = async () => {
  devices.value = await apiRequest<Device[]>('/auth/devices');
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
    created.value = await apiRequest('/auth/devices', {
      method: 'POST',
      body: { name: name.value.trim() },
    });
    copied.value = false;
    name.value = '';
    await load();
  }, 'Não foi possível criar a credencial. Tente de novo.');

async function revoke(device: Device) {
  const sure = await askConfirm({
    title: `Cancelar o acesso de ${device.name}?`,
    message: 'O Guardião desse computador guarda o que registrar até receber uma credencial nova.',
    confirmText: 'Cancelar acesso',
    cancelText: 'Voltar',
    danger: true,
  });
  if (!sure) return;
  await attempt(async () => {
    await apiRequest(`/auth/devices/${device.id}`, { method: 'DELETE' });
    if (created.value?.id === device.id) created.value = null;
    await load();
  }, 'Não foi possível cancelar. Tente de novo.');
}

async function copy() {
  if (!created.value) return;
  try {
    await navigator.clipboard.writeText(created.value.token);
    copied.value = true;
  } catch {
    error.value = 'Não deu para copiar. Selecione a credencial e copie à mão.';
  }
}

function lastUse({ lastUsedAt }: Device) {
  if (!lastUsedAt) return 'Ainda não usada';
  const when = new Date(lastUsedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  return `Último uso: ${when}`;
}

watch(
  () => props.active,
  async (active) => {
    // fora da tela, o segredo não fica guardado
    if (!active) {
      created.value = null;
      return;
    }
    const current = await status().catch(() => null);
    visible.value = Boolean(current?.required && current.authenticated);
    if (visible.value) await attempt(load, 'Não foi possível carregar os computadores.');
  },
  { immediate: true },
);
onBeforeUnmount(() => (created.value = null));
</script>

<style scoped>
.devices {
  display: grid;
  gap: 0.6rem;
  margin-top: 1.5rem;
}
.devices-heading {
  margin: 0;
  font-size: 1.05rem;
}
.devices-hint,
.devices-secret p,
.devices-error {
  margin: 0;
  font-size: 0.85rem;
}
.devices-hint,
.devices-list small {
  color: var(--ink-soft);
}
.devices-error {
  color: #ffb4a8;
  font-weight: 700;
}
.devices-secret {
  display: grid;
  gap: 0.4rem;
  padding: 0.7rem;
  background: rgba(255, 214, 140, 0.1);
  border: 1.5px solid #b98a3f;
  border-radius: 8px;
}
.devices-secret input {
  width: 100%;
  font-family: monospace;
}
.devices-actions,
.devices-add {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.devices-add input {
  flex: 1 1 10rem;
}
.devices-list {
  display: grid;
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.devices-list li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem;
}
.devices-list span {
  display: grid;
  min-width: 0;
  overflow-wrap: anywhere;
}
.devices input {
  min-width: 0;
  padding: 6px 8px;
  background: rgba(255, 252, 242, 0.85);
  border: 1px solid rgba(106, 69, 32, 0.45);
  border-radius: 6px;
  color: #35190a;
}
.devices button {
  min-height: 32px;
  padding: 4px 10px;
  background: rgba(255, 252, 242, 0.85);
  border: 1.5px solid #6a4520;
  border-radius: 7px;
  color: #35190a;
  font-size: 0.8rem;
  font-weight: 700;
  cursor: pointer;
}
.devices button:disabled {
  opacity: 0.55;
  cursor: default;
}
</style>
