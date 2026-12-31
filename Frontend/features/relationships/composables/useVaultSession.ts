import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';
import type { VaultSetupResponse, VaultStatus, VaultUnlockResponse } from '../relationships.types';
import {
  createPlatformBiometricCredential,
  readLocalBiometricId,
  verifyPlatformBiometric,
  writeLocalBiometricId,
} from '../vault-biometric.util';

/** Tempo entre o toque e a janela de escolher arquivo tomar a tela, e quanto esperar por ela. */
const PICKER_OPENS_MS = 4_000;
const PICKER_WAIT_MS = 3 * 60_000;

/** Sessão do Diário Trancado (Item 40): token somente em memória, auto-bloqueio e biometria WebAuthn. */
export function useVaultSession(onUnlocked: () => Promise<void>, onLocked: () => void) {
  const { fetch: apiRequest } = useApiFetch();

  const vaultToken = ref<string | null>(null);
  const vaultStatus = ref<VaultStatus | null>(null);
  const freshRecoveryCode = ref<string | null>(null);
  const localBioAvailable = ref(false);
  const loading = ref(false);
  const busy = ref(false);
  const notice = ref<string | null>(null);
  const error = ref<string | null>(null);

  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  let awayTimer: ReturnType<typeof setTimeout> | null = null;
  let lastContactAt = 0;
  let pickerOpenedAt = 0;
  let lastSave: Promise<boolean> = Promise.resolve(true);

  function vaultHeaders(): Record<string, string> {
    return vaultToken.value ? { 'x-vault-token': vaultToken.value } : {};
  }

  function resetIdleTimer() {
    if (idleTimer) clearTimeout(idleTimer);
    if (!vaultToken.value) return;
    const minutes = vaultStatus.value?.autoLockMinutes ?? 10;
    idleTimer = setTimeout(() => {
      void lockVault('Diário trancado automaticamente por inatividade.');
    }, minutes * 60_000);
  }

  function run<T>(fallback: string, fn: () => Promise<T>): Promise<T | null> {
    const saving = attempt(fallback, fn);
    lastSave = saving.then((result) => result !== null);
    return saving;
  }

  /** Só depois que o pedido em curso der certo. Se falhar, `done` não roda e o texto continua na tela. */
  function afterSave(done: () => void) {
    void lastSave.then((ok) => {
      if (ok) done();
    });
  }

  /** Escrever também é atividade: adia o bloqueio daqui e o do servidor, que só vê os pedidos. */
  function onActivity() {
    if (!vaultToken.value) return;
    resetIdleTimer();
    const minutes = vaultStatus.value?.autoLockMinutes ?? 10;
    if (Date.now() - lastContactAt < (minutes * 60_000) / 3) return;
    lastContactAt = Date.now();
    void apiRequest<VaultStatus>('/relationships/vault/status', {
      method: 'GET',
      headers: vaultHeaders(),
    }).catch(() => undefined);
  }

  /** Escolher uma foto ou onde salvar tira o app da frente; isso não é sair do Quarto. */
  function expectPicker() {
    pickerOpenedAt = Date.now();
  }

  async function attempt<T>(fallback: string, fn: () => Promise<T>): Promise<T | null> {
    busy.value = true;
    error.value = null;
    try {
      const result = await fn();
      lastContactAt = Date.now();
      resetIdleTimer();
      return result;
    } catch (err) {
      error.value = err instanceof Error ? err.message : fallback;
      return null;
    } finally {
      busy.value = false;
    }
  }

  async function loadStatus() {
    loading.value = true;
    error.value = null;
    try {
      vaultStatus.value = await apiRequest<VaultStatus>('/relationships/vault/status', {
        method: 'GET',
        headers: vaultHeaders(),
      });
      localBioAvailable.value = Boolean(
        vaultStatus.value?.biometricEnabled &&
        readLocalBiometricId() === vaultStatus.value.biometricCredentialId,
      );
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Não foi possível verificar o Diário Trancado.';
    } finally {
      loading.value = false;
    }
  }

  async function setupVault(passphrase: string, autoLockMinutes = 10) {
    notice.value = null;
    const res = await run('Não foi possível criar o Diário Trancado.', () =>
      apiRequest<VaultSetupResponse>('/relationships/vault/setup', {
        method: 'POST',
        body: { passphrase, autoLockMinutes },
      }),
    );
    if (res) {
      vaultToken.value = res.vaultToken;
      vaultStatus.value = res.status;
      freshRecoveryCode.value = res.recoveryCode;
      await onUnlocked();
      notice.value = 'Diário Trancado criado com cifragem AES-256-GCM. Guarde o código de recuperação.';
    }
    return res;
  }

  async function unlockVault(payload: {
    passphrase?: string;
    recoveryCode?: string;
    newPassphrase?: string;
  }) {
    notice.value = null;
    const res = await run('Senha ou código de recuperação incorreto.', () =>
      apiRequest<VaultUnlockResponse>('/relationships/vault/unlock', {
        method: 'POST',
        body: payload,
      }),
    );
    if (res) {
      vaultToken.value = res.vaultToken;
      vaultStatus.value = res.status;
      await onUnlocked();
    }
    return res;
  }

  async function lockVault(reason?: string) {
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
    if (awayTimer) clearTimeout(awayTimer);
    awayTimer = null;
    const token = vaultToken.value;
    vaultToken.value = null;
    onLocked();
    if (token) {
      await apiRequest('/relationships/vault/lock', {
        method: 'POST',
        headers: { 'x-vault-token': token },
      }).catch(() => undefined);
    }
    if (vaultStatus.value) {
      vaultStatus.value = { ...vaultStatus.value, unlocked: false };
    }
    if (reason) notice.value = reason;
  }

  /** Troca o código de recuperação; o anterior deixa de valer. */
  async function renewRecoveryCode() {
    notice.value = null;
    const res = await run('Não foi possível gerar um código novo.', () =>
      apiRequest<{ recoveryCode: string }>('/relationships/vault/recovery-code', {
        method: 'POST',
        headers: vaultHeaders(),
      }),
    );
    if (res) freshRecoveryCode.value = res.recoveryCode;
    return res;
  }

  async function updateVaultSettings(payload: {
    autoLockMinutes?: number;
    paused?: boolean;
    discreteNotifications?: boolean;
    offDateTreatsEnabled?: boolean;
    researchAiEnabled?: boolean;
    newPassphrase?: string;
  }) {
    notice.value = null;
    const updated = await run('Não foi possível salvar os ajustes do Diário.', () =>
      apiRequest<VaultStatus>('/relationships/vault/settings', {
        method: 'PATCH',
        headers: vaultHeaders(),
        body: payload,
      }),
    );
    if (updated) {
      vaultStatus.value = updated;
      if (payload.paused === true) {
        await lockVault('Quarto & Diário pausado e silenciado sem apagar seus dados.');
      } else if (payload.paused === false) {
        notice.value = 'Quarto & Diário reativado. Destranque quando quiser acessar.';
      } else {
        notice.value = 'Ajustes do Diário Trancado salvos.';
      }
    }
    return updated;
  }

  async function enableBiometric() {
    notice.value = null;
    return run('Não foi possível ativar a biometria neste aparelho.', async () => {
      const { credentialId, publicKeySpki } = await createPlatformBiometricCredential();
      const res = await apiRequest<{ status: VaultStatus }>('/relationships/vault/biometric/register', {
        method: 'POST',
        headers: vaultHeaders(),
        body: { credentialId, publicKeySpki, label: 'Biometria deste aparelho' },
      });
      writeLocalBiometricId(credentialId);
      vaultStatus.value = res.status;
      localBioAvailable.value = true;
      notice.value = 'Biometria ativada para destrancar este aparelho com rapidez.';
      return res.status;
    });
  }

  async function unlockWithBiometric() {
    const credentialId = readLocalBiometricId();
    if (!credentialId) {
      error.value = 'Biometria indisponível neste aparelho. Use sua senha do Diário.';
      return null;
    }
    return run('Não foi possível destrancar com biometria.', async () => {
      const { challenge } = await apiRequest<{ challenge: string }>(
        '/relationships/vault/biometric/challenge',
        { method: 'POST' },
      );
      const assertion = await verifyPlatformBiometric(credentialId, challenge);
      const res = await apiRequest<VaultUnlockResponse>('/relationships/vault/unlock/biometric', {
        method: 'POST',
        body: { credentialId, challenge, ...assertion },
      });
      vaultToken.value = res.vaultToken;
      vaultStatus.value = res.status;
      await onUnlocked();
      return res;
    });
  }

  async function disableBiometric() {
    const res = await run('Não foi possível desativar a biometria.', () =>
      apiRequest<VaultStatus>('/relationships/vault/biometric', {
        method: 'DELETE',
        headers: vaultHeaders(),
      }),
    );
    if (res) {
      writeLocalBiometricId(null);
      vaultStatus.value = res;
      localBioAvailable.value = false;
      notice.value = 'Biometria desativada.';
    }
    return res;
  }

  function onVisibilityChange() {
    if (awayTimer) clearTimeout(awayTimer);
    awayTimer = null;
    if (!document.hidden || !vaultToken.value) return;
    const lock = () => void lockVault('Diário trancado automaticamente ao sair da aba.');
    if (Date.now() - pickerOpenedAt < PICKER_OPENS_MS) awayTimer = setTimeout(lock, PICKER_WAIT_MS);
    else lock();
  }

  onMounted(() => {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
      document.addEventListener('pointerdown', onActivity);
      document.addEventListener('keydown', onActivity);
      document.addEventListener('input', onActivity);
    }
  });

  onBeforeUnmount(() => {
    if (idleTimer) clearTimeout(idleTimer);
    if (awayTimer) clearTimeout(awayTimer);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      document.removeEventListener('pointerdown', onActivity);
      document.removeEventListener('keydown', onActivity);
      document.removeEventListener('input', onActivity);
    }
  });

  return {
    apiRequest,
    vaultToken,
    vaultStatus,
    freshRecoveryCode,
    localBioAvailable,
    loading,
    busy,
    notice,
    error,
    vaultHeaders,
    run,
    afterSave,
    expectPicker,
    renewRecoveryCode,
    loadStatus,
    setupVault,
    unlockVault,
    lockVault,
    updateVaultSettings,
    enableBiometric,
    unlockWithBiometric,
    disableBiometric,
  };
}
