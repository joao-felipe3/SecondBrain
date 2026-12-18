<template>
  <main class="chronicles-room">
    <!-- no computador o palco tem o tamanho da pintura: o texto fica preso às folhas pintadas nela -->
    <div class="chronicles-stage">
      <ChroniclesFlames />
      <ChroniclesLife />
      <header class="chronicles-header">
        <h1><span>Salão de</span> <span>Crônicas</span></h1>
        <p>Pergaminhos de vitórias, cantos do Bardo e conselhos do Mestre à luz de vela.</p>
      </header>

      <div class="chronicles-grid">
        <section class="sheet sheet--pinned sheet--diary" aria-label="Diário de Aventuras">
          <h2>Diário de Aventuras</h2>
          <p v-if="!entries.length" class="sheet-note">As páginas ainda estão em branco.</p>
          <ul v-else class="entries-list">
            <li v-for="entry in entries" :key="entry._id" class="entry">
              <div class="entry-meta">
                {{ KIND_LABEL[entry.kind] ?? 'Registro'
                }}<span v-if="entry.generationSource === 'ai'"> · escrito por IA</span>
              </div>
              <strong>{{ entry.title }}</strong>
              <p>{{ entry.body }}</p>
            </li>
          </ul>
        </section>

        <section class="sheet sheet--scroll sheet--bard" aria-label="Crônica do Bardo">
          <h2>Crônica do Bardo</h2>
          <p class="bard-verse">
            O Bardo canta a sua semana: os reinos, as batalhas vencidas e a chama que você manteve.
          </p>
          <WaxSealButton
            emblem="note"
            label="Compor crônica"
            busy-label="Compondo…"
            :busy="generatingBard"
            @click="generateBard"
          />
        </section>

        <section class="sheet sheet--pinned sheet--mentor" aria-label="Cena com o Mestre">
          <h2>Cena com o Mestre</h2>
          <p class="sheet-note">uma conversa por semana</p>
          <label class="ink-field">
            <span>O que aprendeu esta semana?</span>
            <textarea v-model="learned" rows="2" />
          </label>
          <label class="ink-field">
            <span>O que ajustar?</span>
            <textarea v-model="adjustment" rows="2" />
          </label>
          <label class="ink-field">
            <span>Foco do Plano do Dia</span>
            <select v-model="weightPreset">
              <option value="keep">Manter pesos atuais</option>
              <option value="balanced">Equilibrado (100/100/100)</option>
              <option value="deadline">Priorizar Prazos</option>
              <option value="deep-work">Priorizar Deep Work / Ondas</option>
            </select>
          </label>
          <WaxSealButton
            emblem="quill"
            label="Registrar conselho"
            busy-label="Registrando…"
            :busy="savingMentor"
            @click="saveMentorScene"
          />
          <p v-if="mentorFeedback" class="sheet-note" role="status">{{ mentorFeedback }}</p>
        </section>
      </div>
    </div>
  </main>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';
import ChroniclesFlames from '~/features/chronicles/components/ChroniclesFlames.vue';
import ChroniclesLife from '~/features/chronicles/components/ChroniclesLife.vue';
import WaxSealButton from '~/features/chronicles/components/WaxSealButton.vue';
import { getUserId } from '~/composables/utils/userId';

interface ChronicleEntryItem {
  _id: string;
  kind: string;
  title: string;
  body: string;
  generationSource: string;
  createdAt?: string;
  periodEnd?: string;
}

const KIND_LABEL: Record<string, string> = {
  victory: 'Vitória',
  epilogue: 'Epílogo',
  relic: 'Relíquia',
  'bard-weekly': 'Canto do Bardo',
  'mentor-note': 'Conselho do Mestre',
};

const { get, post } = useApiFetch();
const entries = ref<ChronicleEntryItem[]>([]);
const generatingBard = ref(false);
const savingMentor = ref(false);
const learned = ref('');
const adjustment = ref('');
const weightPreset = ref<'keep' | 'balanced' | 'deadline' | 'deep-work'>('keep');
const mentorFeedback = ref('');

async function loadEntries() {
  const userId = encodeURIComponent(getUserId());
  const res = await get<{ entries: ChronicleEntryItem[] }>(`/chronicles/${userId}`);
  if (res?.entries) {
    entries.value = res.entries;
    const latest = res.entries[0];
    const latestKey = latest?._id || latest?.createdAt || latest?.periodEnd || '';
    if (latestKey && typeof localStorage !== 'undefined') {
      localStorage.setItem('chronicles-last-seen', latestKey);
    }
  }
}

async function generateBard() {
  generatingBard.value = true;
  try {
    const userId = encodeURIComponent(getUserId());
    await post(`/chronicles/${userId}/bard/generate`);
    await loadEntries();
  } finally {
    generatingBard.value = false;
  }
}

async function saveMentorScene() {
  if (!learned.value.trim() || !adjustment.value.trim()) return;
  savingMentor.value = true;
  mentorFeedback.value = '';
  try {
    const userId = encodeURIComponent(getUserId());
    await post(`/chronicles/${userId}/mentor-scene`, {
      learned: learned.value,
      adjustment: adjustment.value,
      weightPreset: weightPreset.value,
    });
    learned.value = '';
    adjustment.value = '';
    mentorFeedback.value = 'Conselho registrado e pesos ajustados.';
    await loadEntries();
  } catch (err: unknown) {
    mentorFeedback.value = err instanceof Error ? err.message : 'Não foi possível registrar agora.';
  } finally {
    savingMentor.value = false;
  }
}

onMounted(() => {
  void loadEntries();
});
</script>

<style scoped src="~/features/chronicles/chronicles-room.css"></style>
