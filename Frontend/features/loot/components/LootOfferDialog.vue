<template>
  <!-- Oferta de loot (item 16): depois de concluir uma tarefa difícil ou de marco, guardar o que valeu a pena como um
       pacote reutilizável. Recusar não custa nada. -->
  <v-dialog
    :model-value="Boolean(offer)"
    max-width="640"
    content-class="loot-offer-dialog-content"
    scrim="rgba(8, 4, 2, 0.6)"
    @update:model-value="!$event && !saving && dismissOffer()"
  >
    <div v-if="offer" class="lo-scroll" role="dialog" aria-label="Guardar loot de conhecimento">
      <ScrollPanel
        title="Loot de conhecimento"
        subtitle="guardar o que esta missão ensinou"
        @close="dismissOffer"
      >
        <p class="lo-intro">
          Missão difícil concluída! Quer guardar o caminho como um pacote para reaproveitar? Ele também
          vira um modelo de tarefa.
        </p>
        <label class="lo-field">
          <span>Título</span>
          <input v-model="draft.title" type="text" maxlength="80" />
        </label>
        <label class="lo-field">
          <span>Nota (o que funcionou, o que evitar)</span>
          <textarea v-model="draft.note" rows="3" maxlength="1000" />
        </label>
        <label class="lo-field">
          <span>Passos (um por linha)</span>
          <textarea v-model="stepsText" rows="4" />
        </label>
        <label class="lo-field">
          <span>Etiquetas (separadas por vírgula)</span>
          <input v-model="tagsText" type="text" placeholder="Ex.: chinês, revisão" />
        </label>
        <LootBurst v-if="celebrating" />

        <template #footer>
          <button type="button" class="lo-btn" :disabled="saving" @click="dismissOffer">
            Agora não
          </button>
          <button type="button" class="lo-btn lo-btn--main" :disabled="!canSave || saving" @click="save">
            {{ saving ? 'Guardando…' : '✦ Guardar loot ✦' }}
          </button>
        </template>
      </ScrollPanel>
    </div>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import ScrollPanel from '~/components/ui/panels/ScrollPanel.vue';
import LootBurst from '~/features/loot/components/LootBurst.vue';
import { parseTags, useLoot, type LootDraft } from '~/composables/useLoot';

/** Tempo da chuva de moedas antes de fechar. */
const CELEBRATION_MS = 1400;

const { offer, dismissOffer, saveLoot } = useLoot();
const draft = reactive<LootDraft>({
  title: '',
  note: '',
  steps: [],
  tags: [],
  sourceTaskId: null,
  sourceTaskName: '',
  projectId: null,
});
const stepsText = ref('');
const tagsText = ref('');
const saving = ref(false);
const celebrating = ref(false);

watch(
  offer,
  (next) => {
    if (!next) return;
    Object.assign(draft, next);
    stepsText.value = next.steps.join('\n');
    tagsText.value = next.tags.join(', ');
    celebrating.value = false;
  },
  { immediate: true },
);

const canSave = computed(() => draft.title.trim().length > 0);

async function save() {
  if (!canSave.value || saving.value) return;
  saving.value = true;
  try {
    const saved = await saveLoot({
      ...draft,
      title: draft.title.trim(),
      steps: stepsText.value
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 10),
      tags: parseTags(tagsText.value),
    });
    if (saved) {
      celebrating.value = true;
      await new Promise((resolve) => setTimeout(resolve, CELEBRATION_MS));
      dismissOffer();
    }
  } finally {
    saving.value = false;
    celebrating.value = false;
  }
}
</script>

<style>
.loot-offer-dialog-content {
  height: min(88vh, 760px);
  overflow: visible !important;
  box-shadow: none !important;
  background: transparent !important;
}

@media (max-width: 600px) {
  .loot-offer-dialog-content {
    margin: 8px !important;
    max-width: calc(100vw - 16px) !important;
    height: calc(100dvh - 16px);
  }
}
</style>

<style scoped>
.lo-scroll {
  position: relative;
  height: 100%;
}

.lo-intro {
  margin: 0 0 0.9rem;
  font-style: italic;
}

.lo-field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  margin-bottom: 0.8rem;
}

.lo-field input,
.lo-field textarea {
  padding: 0.4rem 0.55rem;
  border: 1px solid rgba(60, 30, 10, 0.45);
  border-radius: 5px;
  background: rgba(255, 250, 235, 0.85);
  color: inherit;
  font: inherit;
  font-size: 1rem;
  resize: vertical;
}

.lo-btn {
  min-height: 2.3rem;
  padding: 0.35rem 1rem;
  border: 1px solid rgba(60, 30, 10, 0.55);
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-weight: 700;
  cursor: pointer;
}

.lo-btn:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.lo-btn--main {
  color: #fff3d6;
  background: linear-gradient(180deg, hsl(40, 60%, 36%), hsl(36, 62%, 26%));
}
</style>
