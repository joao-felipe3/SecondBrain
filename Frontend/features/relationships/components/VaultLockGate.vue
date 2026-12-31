<template>
  <section class="profile-card vault-gate-card" aria-label="Diário Trancado">
    <template v-if="status?.paused">
      <h2>🌙 Quarto &amp; Diário pausado</h2>
      <p class="kitchen-muted">
        A área está escondida na Casa do Herói e todos os lembretes foram silenciados. Nada foi apagado.
      </p>
      <div class="editor-footer">
        <button
          type="button"
          class="kitchen-btn is-primary"
          :disabled="busy"
          data-action="resume-vault"
          @click="emit('resume-paused')"
        >
          Reativar Quarto &amp; Diário
        </button>
      </div>
    </template>

    <template v-else-if="!status?.initialized">
      <h2>🔐 Criar Diário Trancado</h2>
      <p class="kitchen-muted">
        Tudo aqui fica <strong>cifrado em AES-256-GCM</strong> no banco, fora da IA, fora da busca geral
        e fora do jogo (sem XP, pontos nem placares). Escolha uma senha ou PIN próprio do Quarto.
      </p>

      <form class="review-form" @submit.prevent="submitSetup">
        <div class="editor-grid">
          <label>
            <span>Senha ou PIN do Diário (mín. 4 caracteres) *</span>
            <input
              v-model="passphrase"
              type="password"
              class="kitchen-input"
              minlength="4"
              maxlength="128"
              required
              autocomplete="new-password"
              data-input="vault-setup-pass"
              placeholder="Escolha uma senha só sua"
            />
          </label>
          <label>
            <span>Confirmar senha/PIN *</span>
            <input
              v-model="confirmPassphrase"
              type="password"
              class="kitchen-input"
              minlength="4"
              maxlength="128"
              required
              autocomplete="new-password"
              data-input="vault-setup-confirm"
            />
          </label>
          <label>
            <span>Bloqueio automático após inatividade (min)</span>
            <input
              v-model.number="autoLockMinutes"
              type="number"
              min="1"
              max="120"
              class="kitchen-input"
            />
          </label>
        </div>

        <p v-if="mismatch" class="kitchen-banner is-error" role="alert">
          As duas senhas precisam coincidir.
        </p>

        <div class="editor-footer">
          <button
            type="submit"
            class="kitchen-btn is-primary"
            :disabled="busy || passphrase.length < 4 || passphrase !== confirmPassphrase"
            data-action="setup-vault"
          >
            Criar Diário Trancado
          </button>
        </div>
      </form>
    </template>

    <template v-else>
      <h2>🔒 Destrancar Quarto &amp; Diário</h2>
      <p class="kitchen-muted">
        Bloqueio automático em {{ status.autoLockMinutes }} min ou ao sair da aba.
        <template v-if="status.dueDiscreteReminderCount > 0">
          · <strong>{{ status.discreteReminderText }}</strong>
        </template>
      </p>

      <div v-if="localBioAvailable" class="editor-footer">
        <button
          type="button"
          class="kitchen-btn is-primary"
          :disabled="busy"
          data-action="unlock-biometric"
          @click="emit('unlock-biometric')"
        >
          🪪 Destrancar com biometria
        </button>
      </div>

      <form v-if="!recoveryMode" class="review-form" @submit.prevent="submitUnlock">
        <label>
          <span>Senha ou PIN do Diário</span>
          <input
            v-model="passphrase"
            type="password"
            class="kitchen-input"
            required
            autocomplete="current-password"
            data-input="vault-unlock-pass"
            placeholder="Digite sua senha para abrir"
          />
        </label>
        <div class="editor-footer">
          <button
            type="submit"
            class="kitchen-btn is-primary"
            :disabled="busy || !passphrase.trim()"
            data-action="unlock-vault"
          >
            Destrancar
          </button>
          <button type="button" class="kitchen-btn is-ghost is-sm" @click="recoveryMode = true">
            Usar código de recuperação
          </button>
        </div>
      </form>

      <form v-else class="review-form" @submit.prevent="submitRecovery">
        <div class="editor-grid">
          <label>
            <span>Código de recuperação único *</span>
            <input
              v-model="recoveryCode"
              type="text"
              class="kitchen-input"
              required
              data-input="vault-recovery-code"
              placeholder="XXXX-XXXX-XXXX-XXXX"
            />
          </label>
          <label>
            <span>Nova senha/PIN (opcional)</span>
            <input
              v-model="newPassphrase"
              type="password"
              class="kitchen-input"
              minlength="4"
              maxlength="128"
              data-input="vault-recovery-new-pass"
              placeholder="Definir nova senha"
            />
          </label>
        </div>
        <div class="editor-footer">
          <button
            type="submit"
            class="kitchen-btn is-primary"
            :disabled="busy || !recoveryCode.trim()"
            data-action="unlock-recovery"
          >
            Destrancar com código
          </button>
          <button type="button" class="kitchen-btn is-ghost is-sm" @click="recoveryMode = false">
            Voltar para senha
          </button>
        </div>
      </form>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import type { VaultStatus } from '../relationships.types';

defineProps<{
  status: VaultStatus | null;
  localBioAvailable: boolean;
  busy: boolean;
}>();

const emit = defineEmits<{
  setup: [passphrase: string, autoLockMinutes: number];
  unlock: [payload: { passphrase?: string; recoveryCode?: string; newPassphrase?: string }];
  'unlock-biometric': [];
  'resume-paused': [];
}>();

const passphrase = ref('');
const confirmPassphrase = ref('');
const autoLockMinutes = ref(10);
const recoveryMode = ref(false);
const recoveryCode = ref('');
const newPassphrase = ref('');

const mismatch = computed(
  () => confirmPassphrase.value.length > 0 && passphrase.value !== confirmPassphrase.value,
);

function submitSetup() {
  if (passphrase.value.length < 4 || passphrase.value !== confirmPassphrase.value) return;
  emit('setup', passphrase.value, autoLockMinutes.value);
  passphrase.value = '';
  confirmPassphrase.value = '';
}

function submitUnlock() {
  if (!passphrase.value.trim()) return;
  emit('unlock', { passphrase: passphrase.value.trim() });
  passphrase.value = '';
}

function submitRecovery() {
  if (!recoveryCode.value.trim()) return;
  emit('unlock', {
    recoveryCode: recoveryCode.value.trim(),
    ...(newPassphrase.value.trim().length >= 4 ? { newPassphrase: newPassphrase.value.trim() } : {}),
  });
  recoveryCode.value = '';
  newPassphrase.value = '';
}
</script>
