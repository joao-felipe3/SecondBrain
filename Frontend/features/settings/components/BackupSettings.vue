<template>
  <div v-if="view" class="backup">
    <h3>Cópia de segurança</h3>
    <template v-if="view.enabled">
      <p>
        O servidor guarda sozinho uma cópia por dia de tudo, protegida por senha. Cada uma fica por
        {{ view.keepDays }} dias.
      </p>
      <p role="status">{{ lastText }}</p>
      <p v-if="view.failing" class="backup-error" role="alert">
        A última tentativa falhou. O servidor tenta de novo a cada 15 minutos. Confira se a pasta das
        cópias existe e tem espaço.
      </p>
      <div>
        <button type="button" :disabled="busy" @click="call({ method: 'POST' })">
          {{ busy ? 'Aguarde…' : 'Fazer uma agora' }}
        </button>
      </div>
    </template>
    <p v-else>A cópia diária está desligada neste servidor. Para ligar, siga o Project/BACKUP.md.</p>
    <p v-if="error" class="backup-error" role="alert">{{ error }}</p>
  </div>
</template>

<script setup lang="ts">
// O backup diário do servidor (Fase 17, item 6). Diferente do "Exportar tudo", que baixa um arquivo aberto neste aparelho.
import { computed, ref, watch } from 'vue';
import { apiErrorMessage, apiRequest } from '~/composables/api/http';

interface BackupStatus {
  enabled: boolean;
  lastAt: string | null;
  sizeBytes: number | null;
  keepDays: number;
  failing: boolean;
}

const props = defineProps<{ active: boolean }>();
const view = ref<BackupStatus | null>(null);
const busy = ref(false);
const error = ref('');

function sizeText(bytes: number): string {
  const kilobytes = bytes / 1024;
  if (kilobytes < 1024) return `${Math.ceil(kilobytes)} KB`;
  return `${(kilobytes / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;
}

const lastText = computed(() => {
  const { lastAt, sizeBytes } = view.value ?? {};
  if (!lastAt) return 'Ainda não há nenhuma.';
  const when = new Date(lastAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  return `Última: ${when.replace(',', ' às')} (${sizeText(sizeBytes ?? 0)}).`;
});

async function call(options?: Parameters<typeof apiRequest>[1]) {
  busy.value = true;
  error.value = '';
  try {
    const data = await apiRequest<BackupStatus>('/backup', options);
    if (typeof data?.enabled === 'boolean') view.value = data;
  } catch (cause) {
    error.value = apiErrorMessage(cause, 'Não foi possível falar com o servidor. Tente de novo.');
  } finally {
    busy.value = false;
  }
}

watch(
  () => props.active,
  (active) => active && call(),
  { immediate: true },
);
</script>

<style scoped>
.backup {
  display: grid;
  gap: 0.6rem;
  margin-top: 1.5rem;
}
h3 {
  margin: 0;
  font-size: 1.05rem;
}
p {
  margin: 0;
  color: var(--ink-soft);
  font-size: 0.85rem;
}
button {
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
button:disabled {
  opacity: 0.55;
  cursor: default;
}
.backup-error {
  color: #ffb4a8;
  font-weight: 700;
}
</style>
