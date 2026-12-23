<!--
  Salão de Crônicas no celular: uma folha de cada vez (Diário, Memórias, Bardo, Mestre), escolhida nas abas. No
  computador as folhas ficam pregadas no quadro da sala (`ChroniclesRoom.vue`).
-->
<template>
  <PhoneRoom title="Crônicas" art="chronicles" planks>
    <div class="ph-tabs" role="tablist" aria-label="Folhas do Salão de Crônicas">
      <button
        v-for="item in TABS"
        :key="item.id"
        type="button"
        role="tab"
        class="ph-tab"
        :aria-selected="tab === item.id"
        @click="tab = item.id"
      >
        {{ item.label }}
      </button>
    </div>

    <template v-if="tab === 'diary' || tab === 'memories'">
      <article v-for="entry in shown" :key="entry._id" class="ph-paper chronicle-entry">
        <p class="entry-kind">
          {{ KIND_LABEL[entry.kind] ?? 'Registro' }}
          <template v-if="entry.createdAt"> · {{ dateText(entry.createdAt) }}</template>
          <template v-if="entry.generationSource === 'ai'"> · escrito por IA</template>
        </p>
        <h2 class="entry-title">{{ entry.title }}</h2>
        <p class="entry-body">{{ entry.body }}</p>
      </article>
      <p v-if="!shown.length" class="ph-empty">
        {{
          tab === 'memories'
            ? 'A cada 5 níveis, o Bardo guarda aqui o que você fez.'
            : 'As páginas ainda estão em branco.'
        }}
      </p>
    </template>

    <section v-else-if="tab === 'bard'" class="ph-paper chronicle-bard" aria-label="Crônica do Bardo">
      <p class="bard-verse" :class="{ 'is-warning': bardNote?.warn && !singing }" role="status">
        {{ singing && songLine ? songLine.text : (bardNote?.text ?? BARD_VERSE) }}
      </p>
      <WaxSealButton
        v-if="song"
        emblem="note"
        :label="singing ? 'Parar o canto' : 'Ouvir o canto'"
        busy-label="Afinando…"
        :busy="tuning"
        @click="toggleSong"
      />
      <WaxSealButton
        v-else
        emblem="note"
        label="Compor crônica"
        busy-label="Compondo…"
        :busy="generatingBard"
        @click="generateBard"
      />
    </section>

    <!-- `v-show`: trocar de aba no meio da conversa não apaga o que já foi escrito -->
    <div v-show="tab === 'mentor'" class="ph-paper chronicle-mentor">
      <MentorSheet @recorded="loadEntries().catch(() => undefined)" />
    </div>
  </PhoneRoom>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import PhoneRoom from '~/components/phone/PhoneRoom.vue';
import MentorSheet from '~/features/chronicles/components/MentorSheet.vue';
import WaxSealButton from '~/features/chronicles/components/WaxSealButton.vue';
import { BARD_VERSE, KIND_LABEL, useChronicles } from '~/features/chronicles/composables/useChronicles';

const TABS = [
  { id: 'diary', label: 'Diário' },
  { id: 'memories', label: 'Memórias' },
  { id: 'bard', label: 'Bardo' },
  { id: 'mentor', label: 'Mestre' },
] as const;

const {
  entries,
  memories,
  generatingBard,
  bardNote,
  singing,
  songLine,
  song,
  tuning,
  loadEntries,
  generateBard,
  toggleSong,
} = useChronicles();
const tab = ref<(typeof TABS)[number]['id']>('diary');
const shown = computed(() => (tab.value === 'memories' ? memories.value : entries.value));

const dateText = (value: string) =>
  new Date(value).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
</script>

<style scoped>
.chronicle-entry {
  margin-bottom: 8px;
}

.entry-kind {
  color: #8e1408;
  font-size: 0.82rem;
  font-weight: 600;
}

.entry-title {
  margin: 2px 0 4px;
  font-size: 1rem;
  font-weight: 600;
  line-height: 1.3;
}

.entry-body {
  font-size: 0.94rem;
  line-height: 1.5;
  white-space: pre-line;
}

.chronicle-bard {
  padding: 24px 20px;
  text-align: center;
}

.bard-verse {
  margin-bottom: 20px;
  font-size: 1.05rem;
  font-style: italic;
  line-height: 1.55;
}

.bard-verse.is-warning {
  color: #8e1408;
}

.chronicle-bard :deep(.wax-seal) {
  font-size: 1.15rem;
}
</style>
