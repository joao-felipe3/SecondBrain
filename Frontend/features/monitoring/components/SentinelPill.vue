<template>
  <aside
    v-if="isEnabled"
    class="sentinel-pill"
    :class="{ 'is-paused': isPaused, 'is-due': promptDue }"
    aria-label="Sentinela de monitoramento"
  >
    <div class="sentinel-bar">
      <button
        type="button"
        class="sentinel-status-btn"
        :title="isPaused ? 'Vigília pausada — captura desativada' : 'Registrar contexto atual'"
        @click="expanded = !expanded"
      >
        <span aria-hidden="true">{{ isPaused ? '⏸️' : promptDue ? '✨' : '👁️' }}</span>
        <span>{{ statusLabel }}</span>
      </button>

      <button
        type="button"
        class="sentinel-pause-btn"
        :class="{ 'is-resume': isPaused }"
        :aria-label="isPaused ? 'Retomar monitoramento' : 'Pausar monitoramento'"
        @click="onTogglePause"
      >
        {{ isPaused ? 'Retomar' : 'Pausar' }}
      </button>
    </div>

    <form v-if="!isPaused && (expanded || promptDue)" class="sentinel-form" @submit.prevent="onSubmit">
      <p class="sentinel-hint">
        Em que você está agora? URLs, e-mails e tokens são removidos antes de salvar.
      </p>
      <input
        v-model="contextText"
        type="text"
        class="sentinel-input"
        maxlength="140"
        placeholder="Ex.: revisando testes no VS Code"
        aria-label="Contexto atual"
      />
      <input
        v-model="appOrSite"
        type="text"
        class="sentinel-input"
        maxlength="60"
        placeholder="App ou domínio opcional (ex.: vscode, github.com)"
        aria-label="App ou site opcional"
      />
      <p v-if="feedback" class="sentinel-feedback">{{ feedback }}</p>
      <div class="sentinel-actions">
        <button type="button" class="sentinel-btn-ghost" @click="onDismiss">Agora não</button>
        <button type="submit" class="sentinel-btn-main" :disabled="busy || !contextText.trim()">
          {{ busy ? 'Salvando…' : 'Registrar' }}
        </button>
      </div>
      <EmaQuickPrompt />
    </form>
  </aside>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import EmaQuickPrompt from '~/features/monitoring/components/EmaQuickPrompt.vue';
import { useMonitoring } from '~/composables/useMonitoring';

const {
  isEnabled,
  isPaused,
  promptDue,
  busy,
  checkPromptDue,
  dismissPrompt,
  submitSignal,
  togglePause,
} = useMonitoring();

const expanded = ref(false);
const contextText = ref('');
const appOrSite = ref('');
const feedback = ref('');
let timer: ReturnType<typeof setInterval> | null = null;

const statusLabel = computed(() => {
  if (isPaused.value) return 'Vigília pausada';
  if (promptDue.value) return 'Em que você está?';
  return 'Vigília ativa';
});

async function onTogglePause() {
  await togglePause();
}

function onDismiss() {
  expanded.value = false;
  feedback.value = '';
  dismissPrompt();
}

async function onSubmit() {
  feedback.value = '';
  const res = await submitSignal({ text: contextText.value, appOrSite: appOrSite.value });
  if (!res) return;
  if (!res.recorded && res.reason === 'denylisted') {
    feedback.value = 'Descartado pela sua regra de privacidade (Denylist).';
    contextText.value = '';
    appOrSite.value = '';
    return;
  }
  contextText.value = '';
  appOrSite.value = '';
  expanded.value = false;
}

onMounted(() => {
  timer = setInterval(() => {
    void checkPromptDue();
  }, 60_000);
});

onBeforeUnmount(() => {
  if (timer) clearInterval(timer);
});
</script>

<style scoped>
.sentinel-pill {
  position: fixed;
  /* ao lado do botão do foco (canto inferior esquerdo), não por cima dele */
  left: 126px;
  bottom: 14px;
  min-height: 42px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  z-index: 950;
  background: rgba(24, 17, 14, 0.94);
  color: #f5ebd6;
  border: 1px solid rgba(212, 165, 55, 0.35);
  border-radius: 12px;
  padding: 6px 10px;
  max-width: min(310px, calc(100vw - 150px));
  font-size: 0.78rem;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
}
.sentinel-pill.is-paused {
  border-style: dashed;
  border-color: rgba(148, 163, 184, 0.45);
  background: rgba(20, 18, 18, 0.88);
  color: #cbd5e1;
}
.sentinel-pill.is-due {
  border-color: rgba(245, 158, 11, 0.8);
}
.sentinel-bar {
  display: flex;
  align-items: center;
  gap: 8px;
}
.sentinel-status-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 600;
}
.sentinel-pause-btn {
  margin-left: auto;
  padding: 2px 8px;
  border-radius: 6px;
  border: 1px solid rgba(212, 165, 55, 0.35);
  font-size: 0.72rem;
}
.sentinel-pause-btn.is-resume {
  border-color: rgba(34, 197, 94, 0.65);
  background: rgba(34, 197, 94, 0.2);
  color: #dcfce7;
  font-weight: 600;
}
.sentinel-paused-note {
  margin: 6px 0 0;
  font-size: 0.7rem;
  opacity: 0.82;
}
.sentinel-form {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 8px;
}
.sentinel-hint,
.sentinel-feedback {
  margin: 0;
  font-size: 0.7rem;
  opacity: 0.85;
}
.sentinel-input {
  padding: 5px 8px;
  border-radius: 6px;
  border: 1px solid rgba(212, 165, 55, 0.3);
  background: rgba(0, 0, 0, 0.3);
  color: inherit;
}
.sentinel-actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
}
.sentinel-btn-ghost {
  padding: 3px 8px;
  font-size: 0.72rem;
  opacity: 0.8;
}
.sentinel-btn-main {
  padding: 4px 10px;
  border-radius: 6px;
  background: rgba(212, 165, 55, 0.25);
  border: 1px solid rgba(212, 165, 55, 0.6);
  font-weight: 600;
  font-size: 0.72rem;
}

/* celular: acima da barra de baixo */
html.is-phone .sentinel-pill {
  left: 14px;
  bottom: calc(var(--phone-bar) + 12px);
  max-width: min(310px, calc(100vw - 28px));
}

/* sala com botões fixos no rodapé (mural, Meu dia, biblioteca): sobe para não cobrir o botão */
html.is-phone:has(.phone-room.has-dock) .sentinel-pill {
  bottom: calc(var(--phone-bar) + 72px);
}

html.is-phone .sentinel-status-btn,
html.is-phone .sentinel-pause-btn,
html.is-phone .sentinel-btn-ghost,
html.is-phone .sentinel-btn-main,
html.is-phone .sentinel-input {
  min-height: 44px;
}
</style>
