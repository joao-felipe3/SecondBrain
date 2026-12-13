<template>
  <main class="chronicles-room">
    <header class="chronicles-header">
      <h1>📖 Salão de Crônicas</h1>
      <p>Pergaminhos de vitórias, cantos do Bardo e conselhos do Mestre à luz de vela.</p>
    </header>

    <div class="chronicles-grid">
      <section class="chronicle-panel" aria-label="Diário de Aventuras">
        <h2>📜 Diário de Aventuras</h2>
        <p v-if="!entries.length" class="empty-msg">Nenhuma entrada registrada ainda.</p>
        <ul v-else class="entries-list">
          <li v-for="entry in entries" :key="entry._id" class="entry-card">
            <div class="entry-meta">{{ entry.kind }} · {{ entry.generationSource }}</div>
            <strong>{{ entry.title }}</strong>
            <p>{{ entry.body }}</p>
          </li>
        </ul>
      </section>

      <section class="chronicle-panel" aria-label="Crônica do Bardo">
        <h2>🎻 Crônica do Bardo</h2>
        <p class="panel-desc">
          Gera um resumo semanal usando seus reinos, vitórias derrotadas e streak real da guilda.
        </p>
        <v-btn color="amber-darken-2" :loading="generatingBard" @click="generateBard">
          Compor Crônica Semanal
        </v-btn>
      </section>

      <section class="chronicle-panel" aria-label="Cena com o Mestre">
        <h2>🧙 Cena com o Mestre (1×/semana)</h2>
        <v-textarea
          v-model="learned"
          label="O que aprendeu esta semana?"
          rows="2"
          variant="outlined"
          density="compact"
        />
        <v-textarea
          v-model="adjustment"
          label="O que ajustar?"
          rows="2"
          variant="outlined"
          density="compact"
        />
        <v-select
          v-model="weightPreset"
          label="Foco do Plano do Dia"
          :items="[
            { title: 'Manter pesos atuais', value: 'keep' },
            { title: 'Equilibrado (100/100/100)', value: 'balanced' },
            { title: 'Priorizar Prazos', value: 'deadline' },
            { title: 'Priorizar Deep Work / Ondas', value: 'deep-work' },
          ]"
          variant="outlined"
          density="compact"
        />
        <v-btn color="primary" :loading="savingMentor" @click="saveMentorScene">
          Registrar Conselho
        </v-btn>
        <p v-if="mentorFeedback" class="feedback-msg">{{ mentorFeedback }}</p>
      </section>
    </div>
  </main>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';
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

<style scoped>
.chronicles-room {
  min-height: 100vh;
  padding: 24px;
  background: radial-gradient(circle at top, #271d16 0%, #120e0c 70%);
  color: #f5ebd6;
}
.chronicles-header {
  margin-bottom: 20px;
}
.chronicles-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 16px;
}
.chronicle-panel {
  background: rgba(34, 25, 19, 0.88);
  border: 1px solid rgba(217, 179, 108, 0.28);
  border-radius: 12px;
  padding: 16px;
}
.entries-list {
  list-style: none;
  padding: 0;
  margin: 8px 0 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.entry-card {
  padding: 10px;
  border-radius: 8px;
  background: rgba(0, 0, 0, 0.25);
}
.entry-meta,
.panel-desc,
.empty-msg,
.feedback-msg {
  font-size: 0.82rem;
  opacity: 0.85;
}
</style>
