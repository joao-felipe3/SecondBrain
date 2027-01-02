<template>
  <PhoneRoom v-if="isPhone" :vault="vault" />
  <main
    v-else
    v-show="isPhone === false"
    class="hero-house-page private-room"
    :class="{ 'is-open': vault.vaultToken.value }"
  >
    <header class="hero-house-header">
      <div class="hero-house-title-wrap">
        <NuxtLink to="/home" class="kitchen-back-link">← Casa do Herói (Cozinha)</NuxtLink>
        <h1>🔐 Quarto &amp; Diário Trancado</h1>
        <p class="hero-house-subtitle">
          Espaço individual e cifrado para lembrar e agir com quem importa — fora do jogo, fora da busca
          geral e sem falar no lugar de ninguém.
        </p>
      </div>

      <div class="hero-house-wings">
        <button
          v-if="vault.vaultToken.value"
          type="button"
          class="kitchen-btn is-secondary is-sm"
          data-action="lock-vault"
          @click="vault.lockVault('Diário trancado manualmente.')"
        >
          🔒 Trancar agora
        </button>
      </div>
    </header>

    <div v-if="vault.notice.value" class="kitchen-banner is-notice" role="status">
      {{ vault.notice.value }}
    </div>
    <div v-if="vault.error.value" class="kitchen-banner is-error" role="alert">
      {{ vault.error.value }}
    </div>

    <!-- Código de recuperação (Item 40): só com o Quarto aberto, até a pessoa anotar -->
    <section
      v-if="vault.vaultToken.value && vault.freshRecoveryCode.value"
      ref="recoveryBanner"
      class="profile-card recovery-code-banner"
      role="alert"
      data-recovery-banner="true"
    >
      <h3>🔑 Guarde seu código de recuperação único</h3>
      <p class="kitchen-muted">
        Ele fica aqui até você dizer que anotou. Se você esquecer a senha do Diário, ele é a única forma
        de recuperar seus registros cifrados. Códigos anteriores não valem mais.
      </p>
      <p class="recovery-code-display" data-recovery-code="true">{{ vault.freshRecoveryCode.value }}</p>
      <button
        type="button"
        class="kitchen-btn is-primary is-sm"
        @click="vault.freshRecoveryCode.value = null"
      >
        Já anotei em lugar seguro
      </button>
    </section>

    <!-- Cuidado de segurança (Item 33) — nunca sugere "agradar mais", nunca avisa terceiros -->
    <section
      v-if="vault.safetyNotice.value?.triggered"
      class="profile-card safety-support-box"
      role="alert"
      data-safety-notice="true"
    >
      <h3>🛟 Segurança vem em primeiro lugar</h3>
      <p>{{ vault.safetyNotice.value.message }}</p>
      <ul class="peri-workout-list">
        <li v-for="res in vault.safetyNotice.value.resources" :key="res.name" class="peri-workout-item">
          <div>
            <strong>{{ res.name }} · {{ res.contact }}</strong>
            <p class="kitchen-muted">{{ res.note }}</p>
          </div>
        </li>
      </ul>
    </section>

    <div v-if="vault.loading.value && !vault.vaultStatus.value" class="kitchen-loading">
      Verificando fechadura do Quarto...
    </div>

    <VaultLockGate
      v-else-if="!vault.vaultToken.value"
      :status="vault.vaultStatus.value"
      :local-bio-available="vault.localBioAvailable.value"
      :busy="vault.busy.value"
      @setup="vault.setupVault"
      @unlock="vault.unlockVault"
      @unlock-biometric="vault.unlockWithBiometric"
      @resume-paused="vault.updateVaultSettings({ paused: false })"
    />

    <template v-else>
      <section v-if="!vault.activePerson.value" class="profile-card">
        <h2>💛 Criar página do par</h2>
        <p class="kitchen-muted">
          Comece registrando o nome e o essencial (tamanhos, alergias, preferidos e como gosta de ser
          apoiada). Tudo será cifrado antes de ir para o banco.
        </p>
        <form class="review-form" @submit.prevent="createFirstPartner">
          <div class="editor-grid">
            <label>
              <span>Nome *</span>
              <input
                v-model="partnerDraft.displayName"
                type="text"
                class="kitchen-input"
                required
                data-input="partner-name"
                placeholder="Nome ou apelido"
              />
            </label>
            <label>
              <span>Apelido (opcional)</span>
              <input v-model="partnerDraft.nickname" type="text" class="kitchen-input" />
            </label>
            <label>
              <span>Como gosta de ser apoiada</span>
              <input
                v-model="partnerDraft.supportStyle"
                type="text"
                class="kitchen-input"
                placeholder="Ex.: Ouvir primeiro com calma"
              />
            </label>
          </div>
          <button
            type="submit"
            class="kitchen-btn is-primary"
            :disabled="vault.busy.value || !partnerDraft.displayName.trim()"
            data-action="create-partner"
          >
            Criar página cifrada
          </button>
        </form>
      </section>

      <template v-else>
        <nav class="kitchen-tabs" role="tablist" aria-label="Seções do Quarto Privado">
          <button
            v-for="tab in roomTabs"
            :key="tab.id"
            type="button"
            role="tab"
            class="kitchen-tab"
            :class="{ 'is-active': activeTab === tab.id }"
            :aria-selected="activeTab === tab.id"
            @click="activeTab = tab.id"
          >
            {{ tab.label }}
          </button>
        </nav>

        <PrivateRoomTabsPanel
          :active-tab="activeTab"
          :active-person="vault.activePerson.value"
          :vault="vault"
          @select-person="selectPerson"
        />
      </template>
    </template>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import '~/features/home/components/HeroHouse.css';
import { usePhoneLayout } from '~/composables/ui/usePhoneLayout';
import { useRelationshipsVault } from '../composables/useRelationshipsVault';
import PhoneRoom from './PhoneRoom.vue';
import PrivateRoomTabsPanel, { type RoomTabId } from './PrivateRoomTabsPanel.vue';
import VaultLockGate from './VaultLockGate.vue';
import './PrivateRoom.css';

const { isPhone } = usePhoneLayout();
const activeTab = ref<RoomTabId>('capture');
const partnerDraft = reactive({ displayName: '', nickname: '', supportStyle: '' });
const vault = useRelationshipsVault();

// o botão de gerar outro código fica no fim da página, e o código aparece no topo
const recoveryBanner = ref<HTMLElement | null>(null);
watch(recoveryBanner, (banner) => banner?.scrollIntoView?.({ block: 'center' }));

const openThreadsCount = computed(() => vault.threads.value.filter((t) => t.status === 'open').length);

const roomTabs = computed<Array<{ id: RoomTabId; label: string }>>(() => {
  const person = vault.activePerson.value;
  if (person && person.role !== 'partner') {
    return [
      { id: 'capture', label: `⚡ Captura & Fios (${openThreadsCount.value})` },
      { id: 'map', label: `🗺️ ${person.displayName}` },
      { id: 'gifts', label: `🎁 Datas & Presentes (${vault.giftIdeas.value.length})` },
      { id: 'people', label: `👥 Família & Amigos (${vault.people.value.length})` },
      { id: 'privacy', label: '🛡️ Privacidade' },
    ];
  }
  return [
    { id: 'capture', label: `⚡ Captura 5s & Fios (${openThreadsCount.value})` },
    { id: 'map', label: `🗺️ Mapa de ${person?.displayName ?? ''}` },
    { id: 'care', label: `🤲 Cuidado (${vault.careItems.value.length})` },
    { id: 'gifts', label: `🎁 Datas & Presentes (${vault.giftIdeas.value.length})` },
    { id: 'dates', label: `🌙 Encontros & Tempo (${vault.protectedBlocks.value.length})` },
    { id: 'journal', label: `📖 Diário & Reflexões (${vault.moments.value.length})` },
    { id: 'people', label: `👥 Família & Amigos (${vault.people.value.length})` },
    { id: 'research', label: '🔎 Pesquisa IA' },
    { id: 'privacy', label: '🛡️ Privacidade & Cofre' },
  ];
});

async function selectPerson(personId: string) {
  await vault.loadUnlockedData(personId);
  activeTab.value = 'capture';
}

async function createFirstPartner() {
  if (!partnerDraft.displayName.trim()) return;
  const saved = await vault.savePerson({
    displayName: partnerDraft.displayName.trim(),
    nickname: partnerDraft.nickname.trim(),
    role: 'partner',
    isPrimaryPartner: true,
    essentials: { supportStyle: partnerDraft.supportStyle.trim() },
  });
  if (!saved) return;
  partnerDraft.displayName = '';
  partnerDraft.nickname = '';
  partnerDraft.supportStyle = '';
}

onMounted(() => {
  void vault.loadStatus();
});
</script>
