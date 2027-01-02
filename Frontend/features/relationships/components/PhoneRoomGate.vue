<!--
  A capa do diário na frente do Quarto: trancado, para criar, pausado, com o código de recuperação para anotar e, depois
  de aberto, o convite para a primeira pessoa.
-->
<template>
  <div class="gate">
    <div class="gate-scene" aria-hidden="true" />
    <NuxtLink to="/home" class="top-back"><span aria-hidden="true">‹</span> Casa</NuxtLink>

    <section class="cover" :aria-label="cover.title" :data-gate="state">
      <svg class="cover-lock" viewBox="0 0 64 74" aria-hidden="true">
        <path class="lock-rim" :d="arch" />
        <path class="lock-arch" :d="arch" />
        <path class="lock-body" d="M8 33H56V58Q56 70 32 71Q8 70 8 58z" />
        <path class="lock-line" d="M12 37H52V57Q52 65 32 66.5Q12 65 12 57z" />
        <circle cx="32" cy="48" r="5" />
        <path class="lock-hole" d="M30 50L28 60H36L34 50z" />
      </svg>
      <h1>{{ cover.title }}</h1>
      <p v-if="cover.text">{{ cover.text }}</p>

      <template v-if="state === 'locked'">
        <p v-if="status?.dueDiscreteReminderCount" class="cover-pill">Você tem um lembrete</p>
        <p v-else-if="vault.notice.value" class="cover-note" role="status">{{ vault.notice.value }}</p>
      </template>
      <p v-if="vault.error.value && !recovering" class="cover-error" role="alert">
        {{ vault.error.value }}
      </p>

      <form v-if="state === 'locked'" class="cover-form" @submit.prevent="unlock">
        <PhoneRoomSecret v-model="secret" label="Senha ou PIN" data-input="vault-unlock-pass" />
        <button type="submit" class="cover-go" :disabled="busy || !secret.trim()">
          {{ busy ? 'Abrindo…' : 'Abrir' }}
        </button>
        <button
          v-if="vault.localBioAvailable.value"
          type="button"
          class="cover-plain"
          data-action="unlock-biometric"
          :disabled="busy"
          @click="enter(vault.unlockWithBiometric)"
        >
          Usar a biometria
        </button>
        <button type="button" class="cover-link" @click="recover">Esqueci a senha</button>
      </form>

      <form v-else-if="state === 'create'" class="cover-form" @submit.prevent="create">
        <PhoneRoomSecret
          v-model="secret"
          label="Escolha uma senha ou PIN"
          fresh
          data-input="vault-setup-pass"
        />
        <PhoneRoomSecret v-model="again" label="Repita a senha" fresh data-input="vault-setup-confirm" />
        <p v-if="hint" class="cover-note" role="status">{{ hint }}</p>
        <button type="submit" class="cover-go" :disabled="busy || !canCreate">
          {{ busy ? 'Criando…' : 'Criar o diário' }}
        </button>
        <p class="cover-note">Depois você recebe um código de recuperação para anotar.</p>
      </form>

      <template v-else-if="state === 'code'">
        <p class="cover-code" data-recovery-code="true">{{ vault.freshRecoveryCode.value }}</p>
        <button type="button" class="cover-go" @click="freshRecoveryCode = null">
          Já anotei em lugar seguro
        </button>
      </template>

      <button v-else-if="cover.button" type="button" class="cover-go" :disabled="busy" @click="act">
        {{ cover.button }}
      </button>
    </section>

    <PhoneAcademyBottom
      v-if="recovering"
      title="Usar o código de recuperação"
      close-text=""
      @close="recovering = false"
    >
      <form class="gate-sheet" @submit.prevent="unlockWithCode">
        <p class="lf-small">É o que você anotou ao criar o diário.</p>
        <p v-if="vault.error.value" class="lf-notice is-error" role="alert">{{ vault.error.value }}</p>
        <input
          v-model="code"
          type="text"
          class="lf-input gate-code"
          aria-label="Código de recuperação"
          data-input="vault-recovery-code"
          placeholder="XXXX-XXXX-XXXX-XXXX"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck="false"
        />
        <label class="lf-field">Nova senha (se quiser trocar)</label>
        <PhoneRoomSecret v-model="secret" label="Mínimo de 4 caracteres" fresh />
        <div class="lf-row">
          <button type="button" class="lf-plain" @click="recovering = false">Voltar</button>
          <button type="submit" class="lf-go" :disabled="busy || !code.trim() || tooShort">
            Abrir com o código
          </button>
        </div>
      </form>
    </PhoneAcademyBottom>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import PhoneRoomSecret from './PhoneRoomSecret.vue';

const MIN_SECRET = 4;
const arch = 'M17 34V22a15 15 0 0 1 30 0V34';

const props = defineProps<{ vault: ReturnType<typeof useRelationshipsVault> }>();
const emit = defineEmits<{ 'first-person': [] }>();

// as referências do cofre, não cópias
const { error, freshRecoveryCode } = props.vault;
const status = computed(() => props.vault.vaultStatus.value);
const busy = computed(() => props.vault.busy.value || props.vault.loading.value);

/** a lista de pessoas já veio: sem ela não dá para dizer que o diário está vazio */
const opened = ref(Boolean(props.vault.vaultToken.value));

const state = computed(() => {
  if (props.vault.vaultToken.value) {
    if (freshRecoveryCode.value) return 'code';
    return opened.value ? 'first' : 'opening';
  }
  if (!status.value) return props.vault.loading.value ? 'loading' : 'failed';
  if (status.value.paused) return 'paused';
  return status.value.initialized ? 'locked' : 'create';
});

const COVERS: Record<typeof state.value, { title: string; text?: string; button?: string }> = {
  loading: { title: 'Quarto', text: 'Procurando a chave…' },
  failed: { title: 'O Quarto não abriu', button: 'Tentar de novo' },
  opening: { title: 'Abrindo o diário' },
  locked: { title: 'Diário trancado' },
  create: {
    title: 'Criar o diário',
    text: 'Um lugar só seu para lembrar de quem importa. Fica cifrado, fora da busca, da IA e do jogo.',
  },
  paused: {
    title: 'Quarto em pausa',
    text: 'Os lembretes estão em silêncio e ele não aparece na Casa. Nada foi apagado.',
    button: 'Voltar a usar',
  },
  code: {
    title: 'Guarde este código',
    text: 'Se você esquecer a senha, só ele abre o diário. Os códigos anteriores não valem mais.',
  },
  first: {
    title: 'O diário está em branco',
    text: 'Comece pela página de alguém que importa para você.',
    button: 'Criar a primeira página',
  },
};
const cover = computed(() => {
  const now = COVERS[state.value];
  // as pessoas não carregaram: dá para tentar outra vez sem digitar a senha de novo
  return state.value === 'opening' && error.value ? { ...now, button: 'Tentar de novo' } : now;
});

const secret = ref('');
const again = ref('');
const code = ref('');
const recovering = ref(false);

const tooShort = computed(() => secret.value.length > 0 && secret.value.trim().length < MIN_SECRET);
const canCreate = computed(
  () => secret.value.trim().length >= MIN_SECRET && secret.value === again.value,
);
const hint = computed(() => {
  if (again.value && tooShort.value) return 'Use pelo menos 4 caracteres.';
  return again.value && !secret.value.startsWith(again.value) ? 'As duas senhas estão diferentes.' : '';
});

/** Abre de um dos jeitos e só então diz se o diário está vazio. */
async function enter(open: () => Promise<unknown>) {
  try {
    const result = await open();
    if (result !== null) opened.value = true;
  } catch {
    error.value = 'As páginas não carregaram. Confira a conexão.';
  }
}

async function unlock() {
  const passphrase = secret.value.trim();
  secret.value = '';
  await enter(() => props.vault.unlockVault({ passphrase }));
}
async function create() {
  if (!canCreate.value) return;
  await enter(() => props.vault.setupVault(secret.value.trim()));
  secret.value = '';
  again.value = '';
}
function recover() {
  secret.value = '';
  error.value = null;
  recovering.value = true;
}
async function unlockWithCode() {
  const newPassphrase = secret.value.trim();
  await enter(async () => {
    const result = await props.vault.unlockVault({
      recoveryCode: code.value.trim(),
      ...(newPassphrase ? { newPassphrase } : {}),
    });
    if (result) recovering.value = false;
    return result;
  });
}

function act() {
  const { vault } = props;
  if (state.value === 'first') emit('first-person');
  else if (state.value === 'paused') void vault.updateVaultSettings({ paused: false });
  else if (state.value === 'failed') void vault.loadStatus();
  else {
    error.value = null;
    void enter(() => vault.loadUnlockedData());
  }
}
</script>

<style scoped src="~/features/academy/components/PhoneAcademyTop.css"></style>
<style scoped src="./PhoneRoomGate.css"></style>
