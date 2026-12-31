<template>
  <section class="profile-form" aria-label="Privacidade, bloqueio e controles do Diário Trancado">
    <article class="profile-card">
      <h3>🛡️ Privacidade e Limites (Itens 40–46)</h3>
      <p class="kitchen-muted">
        Conteúdo cifrado em <strong>AES-256-GCM</strong> no banco, 100% fora do jogo (sem XP, moedas nem
        placares), fora da busca geral, fora da memória da IA e sem rastreamento.
      </p>

      <form class="review-form" @submit.prevent="saveSettings">
        <div class="editor-grid">
          <label>
            <span>Bloqueio automático por inatividade (minutos)</span>
            <input
              v-model.number="autoLockMinutes"
              type="number"
              min="1"
              max="120"
              class="kitchen-input"
            />
          </label>
          <label>
            <span>Trocar senha/PIN do Diário (opcional)</span>
            <input
              v-model="newPassphrase"
              type="password"
              minlength="4"
              maxlength="128"
              class="kitchen-input"
              placeholder="Deixe vazio para manter a atual"
            />
          </label>
        </div>

        <label class="kitchen-checkbox">
          <input v-model="discreteNotifications" type="checkbox" data-toggle="discrete-notices" />
          <span>
            <strong>Avisar no celular (Item 41):</strong> chega apenas <em>"Você tem um lembrete"</em>,
            sem nome nem conteúdo (inclusive no relógio). Desligado, os lembretes só aparecem aqui dentro
          </span>
        </label>

        <label class="kitchen-checkbox">
          <input v-model="offDateTreatsEnabled" type="checkbox" data-toggle="off-date-treats" />
          <span>
            <strong>Mimo fora de data (Item 21):</strong> sugestão ocasional tirada das notas, sem
            frequência fixa nem contador de dias
          </span>
        </label>

        <label class="kitchen-checkbox">
          <input v-model="researchAiEnabled" type="checkbox" data-toggle="research-ai-enabled" />
          <span>
            <strong>Pesquisa web com IA sob pedido (Itens 36–38):</strong> desligada, a aba Pesquisa usa
            apenas suas notas locais (nada sai do cofre)
          </span>
        </label>

        <div class="editor-footer">
          <button type="submit" class="kitchen-btn is-primary is-sm" :disabled="busy">
            Salvar ajustes do cofre
          </button>
          <button
            v-if="!status?.biometricEnabled"
            type="button"
            class="kitchen-btn is-secondary is-sm"
            :disabled="busy"
            data-action="enable-biometric"
            @click="emit('enable-biometric')"
          >
            🪪 Ativar biometria neste aparelho
          </button>
          <button
            v-else
            type="button"
            class="kitchen-btn is-ghost is-sm"
            :disabled="busy"
            @click="emit('disable-biometric')"
          >
            Desativar biometria
          </button>
          <button
            type="button"
            class="kitchen-btn is-ghost is-sm"
            :disabled="busy"
            data-action="renew-recovery"
            @click="emit('renew-recovery')"
          >
            🔑 Gerar novo código de recuperação
          </button>
        </div>
      </form>
    </article>

    <article class="profile-card">
      <h3>🌙 Pausar ou Exportar / Apagar Pessoa (Item 45)</h3>

      <div class="editor-footer">
        <button
          type="button"
          class="kitchen-btn is-secondary is-sm"
          :disabled="busy"
          data-action="pause-vault"
          @click="emit('pause-vault')"
        >
          🌙 Pausar Quarto &amp; Diário (esconde e silencia sem apagar)
        </button>

        <button
          v-if="activePerson"
          type="button"
          class="kitchen-btn is-secondary is-sm"
          :disabled="busy"
          data-action="export-person"
          @click="emit('export-person', activePerson.id)"
        >
          📦 Exportar tudo de {{ activePerson.displayName }} (JSON)
        </button>
      </div>

      <div v-if="activePerson" class="danger-zone">
        <div>
          <strong>Apagar tudo de {{ activePerson.displayName }} de uma vez</strong>
          <p class="kitchen-muted">
            Remove imediatamente o mapa, todas as notas e todos os fios abertos desta pessoa.
          </p>
        </div>
        <button
          v-if="!confirmDelete"
          type="button"
          class="kitchen-btn is-danger is-sm"
          :disabled="busy"
          @click="confirmDelete = true"
        >
          Apagar pessoa
        </button>
        <div v-else class="danger-confirm">
          <button
            type="button"
            class="kitchen-btn is-danger is-sm"
            :disabled="busy"
            data-action="confirm-delete-person"
            @click="handleDeletePerson"
          >
            Confirmar exclusão total
          </button>
          <button type="button" class="kitchen-btn is-ghost is-sm" @click="confirmDelete = false">
            Cancelar
          </button>
        </div>
      </div>
    </article>
  </section>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import type { RelationshipPersonItem, VaultStatus } from '../relationships.types';

const props = defineProps<{
  status: VaultStatus | null;
  activePerson: RelationshipPersonItem | null;
  busy: boolean;
}>();

const emit = defineEmits<{
  'update-settings': [
    payload: {
      autoLockMinutes?: number;
      discreteNotifications?: boolean;
      offDateTreatsEnabled?: boolean;
      researchAiEnabled?: boolean;
      newPassphrase?: string;
    },
  ];
  'renew-recovery': [];
  'pause-vault': [];
  'enable-biometric': [];
  'disable-biometric': [];
  'export-person': [personId: string];
  'delete-person': [personId: string];
}>();

const autoLockMinutes = ref(10);
const discreteNotifications = ref(true);
const offDateTreatsEnabled = ref(true);
const researchAiEnabled = ref(true);
const newPassphrase = ref('');
const confirmDelete = ref(false);

watch(
  () => props.status,
  (s) => {
    if (!s) return;
    autoLockMinutes.value = s.autoLockMinutes;
    discreteNotifications.value = s.discreteNotifications;
    offDateTreatsEnabled.value = s.offDateTreatsEnabled !== false;
    researchAiEnabled.value = s.researchAiEnabled !== false;
  },
  { immediate: true },
);

function saveSettings() {
  emit('update-settings', {
    autoLockMinutes: autoLockMinutes.value,
    discreteNotifications: discreteNotifications.value,
    offDateTreatsEnabled: offDateTreatsEnabled.value,
    researchAiEnabled: researchAiEnabled.value,
    ...(newPassphrase.value.trim().length >= 4 ? { newPassphrase: newPassphrase.value.trim() } : {}),
  });
  newPassphrase.value = '';
}

function handleDeletePerson() {
  if (!props.activePerson) return;
  confirmDelete.value = false;
  emit('delete-person', props.activePerson.id);
}
</script>
