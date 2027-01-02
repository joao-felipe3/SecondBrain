<!-- "Cofre e privacidade": a lista e, tocando numa linha, a folha daquele ajuste. Fechar uma delas volta para a lista. -->
<template>
  <PhoneAcademyBottom
    :key="step"
    :title="TITLES[step]"
    :close-text="step === 'menu' ? 'Fechar' : 'Voltar'"
    @close="step === 'menu' ? $emit('close') : turn('menu')"
  >
    <p v-if="vault.error.value" class="lf-notice is-error" role="alert">{{ vault.error.value }}</p>

    <template v-if="step === 'menu'">
      <ul class="lf-list">
        <li v-for="row in rows" :key="row.title">
          <button type="button" class="lf-item vault-row" :disabled="busy" @click="row.run()">
            <span>
              <strong>{{ row.title }}</strong>
              <span class="lf-small">{{ row.text }}</span>
            </span>
            <i aria-hidden="true">›</i>
          </button>
        </li>
      </ul>
      <label v-for="item in SWITCHES" :key="item.key" class="lf-switch is-boxed">
        <span>
          {{ item.title }}
          <span class="lf-small">{{ item.text }}</span>
        </span>
        <input
          type="checkbox"
          :checked="status?.[item.key] !== false"
          :disabled="busy"
          :data-toggle="item.key"
          @change="toggle(item.key, $event.target as HTMLInputElement)"
        />
      </label>
    </template>

    <template v-else-if="step === 'lock'">
      <p class="lf-text">
        Quanto tempo parado até o diário se trancar. Ao sair do app ele tranca na hora.
      </p>
      <PhoneAcademySeg
        :model-value="String(minutes)"
        :options="times"
        :disabled="busy"
        label="Minutos parado"
        @update:model-value="setMinutes"
      />
    </template>

    <template v-else-if="step === 'key'">
      <form class="vault-form" @submit.prevent="changeSecret">
        <PhoneRoomSecret v-model="secret" label="Nova senha ou PIN" fresh data-input="vault-new-pass" />
        <button type="submit" class="lf-go" :disabled="busy || secret.trim().length < 4">
          Trocar a senha
        </button>
      </form>
      <button
        type="button"
        class="lf-plain"
        data-action="renew-recovery"
        :disabled="busy"
        @click="renew"
      >
        Gerar outro código de recuperação
      </button>
      <button
        v-if="status?.biometricEnabled"
        type="button"
        class="lf-plain"
        :disabled="busy"
        @click="vault.disableBiometric()"
      >
        Parar de usar a biometria
      </button>
      <button
        v-else-if="canUseBiometric"
        type="button"
        class="lf-plain"
        data-action="enable-biometric"
        :disabled="busy"
        @click="vault.enableBiometric()"
      >
        Usar a biometria neste aparelho
      </button>
    </template>

    <template v-else>
      <p class="lf-text">
        Mapa, anotações, assuntos, datas, presentes e diário de {{ person.displayName }}.
      </p>
      <button
        type="button"
        class="lf-go"
        data-action="export-person"
        :disabled="busy"
        @click="vault.exportPerson(person.id)"
      >
        Salvar uma cópia
      </button>
      <button
        type="button"
        class="lf-plain is-danger"
        data-action="delete-person"
        :disabled="busy"
        @click="erase"
      >
        Apagar tudo de {{ person.displayName }}
      </button>
    </template>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { askConfirm } from '~/composables/ui/useConfirm';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import PhoneAcademySeg from '~/features/academy/components/PhoneAcademySeg.vue';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import type { RelationshipPersonItem } from '../relationships.types';
import PhoneRoomSecret from './PhoneRoomSecret.vue';

type Step = 'menu' | 'lock' | 'key' | 'data';
type Switch = 'discreteNotifications' | 'offDateTreatsEnabled' | 'researchAiEnabled';

const props = defineProps<{
  vault: ReturnType<typeof useRelationshipsVault>;
  person: RelationshipPersonItem;
}>();
const emit = defineEmits<{ close: [] }>();

const { error } = props.vault;
const status = computed(() => props.vault.vaultStatus.value);
const busy = computed(() => props.vault.busy.value);
const minutes = computed(() => status.value?.autoLockMinutes ?? 10);

const step = ref<Step>('menu');
const TITLES: Record<Step, string> = {
  menu: 'Cofre e privacidade',
  lock: 'Trancar sozinho',
  key: 'Senha e código',
  data: `Os dados de ${props.person.displayName}`,
};
function turn(next: Step) {
  error.value = null;
  secret.value = '';
  step.value = next;
}

const rows = computed(() => [
  {
    title: 'Trancar sozinho',
    text: `Depois de ${minutes.value} min parado, ou ao sair do app`,
    run: () => turn('lock'),
  },
  {
    title: 'Senha e código de recuperação',
    text: 'Trocar a senha ou gerar outro código',
    run: () => turn('key'),
  },
  {
    title: `Exportar ou apagar ${props.person.displayName}`,
    text: 'Tudo o que está guardado sobre a pessoa',
    run: () => turn('data'),
  },
  { title: 'Pausar o Quarto', text: 'Esconde e silencia, sem apagar nada', run: () => void pause() },
]);

const SWITCHES: ReadonlyArray<{ key: Switch; title: string; text: string }> = [
  {
    key: 'discreteNotifications',
    title: 'Avisos discretos no celular',
    text: 'Só dizem "Você tem um lembrete"',
  },
  {
    key: 'offDateTreatsEnabled',
    title: 'Mimo fora de data',
    text: 'Uma ideia de vez em quando, das notas',
  },
  {
    key: 'researchAiEnabled',
    title: 'Pesquisar com IA',
    text: 'Só quando você pede, e mostra o que sai',
  },
];
async function toggle(key: Switch, box: HTMLInputElement) {
  const saved = await props.vault.updateVaultSettings({ [key]: box.checked });
  // não salvou: a chave volta para onde estava
  if (!saved) box.checked = status.value?.[key] !== false;
}

const times = computed(() =>
  [...new Set([2, 5, 10, 30, minutes.value])]
    .sort((a, b) => a - b)
    .map((value) => ({ id: String(value), label: `${value} min` })),
);
async function setMinutes(value: string) {
  if (await props.vault.updateVaultSettings({ autoLockMinutes: Number(value) })) turn('menu');
}

const secret = ref('');
/** o app Android não tem a biometria do navegador */
const canUseBiometric = typeof window !== 'undefined' && 'PublicKeyCredential' in window;
async function changeSecret() {
  const newPassphrase = secret.value.trim();
  if (newPassphrase.length < 4) return;
  if (await props.vault.updateVaultSettings({ newPassphrase })) turn('menu');
}
async function renew() {
  const sure = await askConfirm({
    title: 'Gerar outro código?',
    message: 'O código que você tem anotado deixa de valer.',
    confirmText: 'Gerar outro',
  });
  if (sure && (await props.vault.renewRecoveryCode())) emit('close');
}
async function pause() {
  const sure = await askConfirm({
    title: 'Pausar o Quarto?',
    message: 'Ele some da Casa e os lembretes param. Para voltar, abra o Quarto pelo mesmo endereço.',
    confirmText: 'Pausar',
  });
  if (sure) await props.vault.updateVaultSettings({ paused: true });
}
async function erase() {
  const sure = await askConfirm({
    title: `Apagar tudo de ${props.person.displayName}?`,
    message:
      'O mapa, as anotações, os assuntos, os presentes e o diário somem na hora. Não dá para desfazer.',
    confirmText: 'Apagar tudo',
    danger: true,
  });
  if (sure && (await props.vault.deletePerson(props.person.id))) emit('close');
}
</script>

<style scoped>
.vault-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.vault-row > span {
  flex: 1;
  min-width: 0;
}

.vault-row i {
  color: #8a5f2c;
  font-size: 1.15rem;
  font-style: normal;
}

.vault-form {
  display: grid;
  gap: 10px;
  margin-bottom: 4px;
}

.lf-switch.is-boxed {
  min-height: 52px;
  font-weight: 600;
}

.lf-switch .lf-small {
  font-weight: 400;
}
</style>
