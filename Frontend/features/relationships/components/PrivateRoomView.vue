<template>
  <main class="hero-house-page">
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
          v-if="vaultToken"
          type="button"
          class="kitchen-btn is-secondary is-sm"
          data-action="lock-vault"
          @click="lockVault('Diário trancado manualmente.')"
        >
          🔒 Trancar agora
        </button>
      </div>
    </header>

    <div v-if="notice" class="kitchen-banner is-notice" role="status">{{ notice }}</div>
    <div v-if="error" class="kitchen-banner is-error" role="alert">{{ error }}</div>

    <!-- Código de recuperação único exibido uma vez na criação (Item 40) -->
    <section
      v-if="freshRecoveryCode"
      class="profile-card recovery-code-banner"
      role="alert"
      data-recovery-banner="true"
    >
      <h3>🔑 Guarde seu código de recuperação único</h3>
      <p class="kitchen-muted">
        Este código aparece <strong>uma única vez</strong>. Se você esquecer a senha do Diário, ele é a
        única forma de recuperar seus registros cifrados.
      </p>
      <p class="recovery-code-display" data-recovery-code="true">{{ freshRecoveryCode }}</p>
      <button type="button" class="kitchen-btn is-primary is-sm" @click="freshRecoveryCode = null">
        Já anotei em lugar seguro
      </button>
    </section>

    <!-- Cuidado de segurança (Item 33) — nunca sugere "agradar mais", nunca avisa terceiros -->
    <section
      v-if="safetyNotice?.triggered"
      class="profile-card safety-support-box"
      role="alert"
      data-safety-notice="true"
    >
      <h3>🛟 Segurança vem em primeiro lugar</h3>
      <p>{{ safetyNotice.message }}</p>
      <ul class="peri-workout-list">
        <li v-for="res in safetyNotice.resources" :key="res.name" class="peri-workout-item">
          <div>
            <strong>{{ res.name }} · {{ res.contact }}</strong>
            <p class="kitchen-muted">{{ res.note }}</p>
          </div>
        </li>
      </ul>
    </section>

    <div v-if="loading && !vaultStatus" class="kitchen-loading">Verificando fechadura do Quarto...</div>

    <VaultLockGate
      v-else-if="!vaultToken"
      :status="vaultStatus"
      :local-bio-available="localBioAvailable"
      :busy="busy"
      @setup="setupVault"
      @unlock="unlockVault"
      @unlock-biometric="unlockWithBiometric"
      @resume-paused="updateVaultSettings({ paused: false })"
    />

    <template v-else>
      <section v-if="!activePerson" class="profile-card">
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
            :disabled="busy || !partnerDraft.displayName.trim()"
            data-action="create-partner"
          >
            Criar página cifrada
          </button>
        </form>
      </section>

      <template v-else>
        <nav class="kitchen-tabs" role="tablist" aria-label="Seções do Quarto Privado">
          <button
            type="button"
            role="tab"
            class="kitchen-tab"
            :class="{ 'is-active': activeTab === 'capture' }"
            :aria-selected="activeTab === 'capture'"
            @click="activeTab = 'capture'"
          >
            ⚡ Captura 5s &amp; Fios ({{ openThreadsCount }})
          </button>
          <button
            type="button"
            role="tab"
            class="kitchen-tab"
            :class="{ 'is-active': activeTab === 'map' }"
            :aria-selected="activeTab === 'map'"
            @click="activeTab = 'map'"
          >
            🗺️ Mapa de {{ activePerson.displayName }}
          </button>
          <button
            type="button"
            role="tab"
            class="kitchen-tab"
            :class="{ 'is-active': activeTab === 'privacy' }"
            :aria-selected="activeTab === 'privacy'"
            @click="activeTab = 'privacy'"
          >
            🛡️ Privacidade &amp; Cofre
          </button>
        </nav>

        <QuickCaptureAndThreadsTab
          v-if="activeTab === 'capture'"
          :person-id="activePerson.id"
          :notes="notes"
          :threads="threads"
          :busy="busy"
          @quick-capture="createNote"
          @organize-note="updateNote"
          @add-thread="createThread"
          @update-thread="updateThread"
          @delete-thread="deleteThread"
        />

        <PartnerMapTab
          v-else-if="activeTab === 'map'"
          :person="activePerson"
          :notes="notes"
          :busy="busy"
          @save-person="savePerson"
          @update-note="updateNote"
          @delete-note="deleteNote"
          @add-circle="upsertCircleMember"
          @remove-circle="removeCircleMember"
          @add-goal="upsertGoal"
          @remove-goal="removeGoal"
        />

        <VaultPrivacyTab
          v-else
          :status="vaultStatus"
          :active-person="activePerson"
          :busy="busy"
          @update-settings="updateVaultSettings"
          @pause-vault="updateVaultSettings({ paused: true })"
          @enable-biometric="enableBiometric"
          @disable-biometric="disableBiometric"
          @export-person="exportPerson"
          @delete-person="deletePerson"
        />
      </template>
    </template>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import '~/features/home/components/HeroHouse.css';
import { useRelationshipsVault } from '../composables/useRelationshipsVault';
import PartnerMapTab from './PartnerMapTab.vue';
import QuickCaptureAndThreadsTab from './QuickCaptureAndThreadsTab.vue';
import VaultLockGate from './VaultLockGate.vue';
import VaultPrivacyTab from './VaultPrivacyTab.vue';
import './PrivateRoom.css';

const activeTab = ref<'capture' | 'map' | 'privacy'>('capture');
const partnerDraft = reactive({ displayName: '', nickname: '', supportStyle: '' });

const {
  vaultToken,
  vaultStatus,
  freshRecoveryCode,
  activePerson,
  notes,
  threads,
  safetyNotice,
  loading,
  busy,
  notice,
  error,
  localBioAvailable,
  loadStatus,
  setupVault,
  unlockVault,
  lockVault,
  updateVaultSettings,
  enableBiometric,
  unlockWithBiometric,
  disableBiometric,
  savePerson,
  upsertCircleMember,
  removeCircleMember,
  upsertGoal,
  removeGoal,
  createNote,
  updateNote,
  deleteNote,
  createThread,
  updateThread,
  deleteThread,
  exportPerson,
  deletePerson,
} = useRelationshipsVault();

const openThreadsCount = computed(() => threads.value.filter((t) => t.status === 'open').length);

async function createFirstPartner() {
  if (!partnerDraft.displayName.trim()) return;
  await savePerson({
    displayName: partnerDraft.displayName.trim(),
    nickname: partnerDraft.nickname.trim(),
    role: 'partner',
    isPrimaryPartner: true,
    essentials: { supportStyle: partnerDraft.supportStyle.trim() },
  });
  partnerDraft.displayName = '';
  partnerDraft.nickname = '';
  partnerDraft.supportStyle = '';
}

onMounted(() => {
  void loadStatus();
});
</script>
