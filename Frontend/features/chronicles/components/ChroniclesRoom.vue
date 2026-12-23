<!-- A sala pintada do Salão de Crônicas, no computador. No celular é a `PhoneChronicles.vue`. -->
<template>
  <main class="chronicles-room">
    <!-- no computador o palco tem o tamanho da pintura: o texto fica preso às folhas pintadas nela -->
    <div class="chronicles-stage">
      <ChroniclesFlames />
      <ChroniclesLife :mouth="mouth" :singing="singing" />
      <header class="chronicles-header">
        <h1><span>Salão de</span> <span>Crônicas</span></h1>
        <p>Pergaminhos de vitórias, cantos do Bardo e conselhos do Mestre à luz de vela.</p>
      </header>

      <div class="chronicles-grid">
        <section class="sheet sheet--pinned sheet--diary" aria-label="Diário de Aventuras">
          <h2>Diário de Aventuras</h2>
          <div class="diary-tabs">
            <button type="button" :aria-pressed="!onlyMemories" @click="onlyMemories = false">
              Tudo
            </button>
            <button type="button" :aria-pressed="onlyMemories" @click="onlyMemories = true">
              Memórias
            </button>
          </div>
          <p v-if="!shownEntries.length" class="sheet-note">
            {{
              onlyMemories
                ? 'A cada 5 níveis, o Bardo guarda aqui o que você fez.'
                : 'As páginas ainda estão em branco.'
            }}
          </p>
          <ul v-else class="entries-list">
            <li v-for="entry in shownEntries" :key="entry._id" class="entry">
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
          <!-- o recado do Bardo toma o lugar do verso: a folha não tem espaço sob o lacre -->
          <p class="bard-verse" :class="{ 'is-warning': bardNote?.warn && !singing }" role="status">
            {{ singing && songLine ? songLine.text : (bardNote?.text ?? BARD_VERSE) }}
          </p>
          <!-- com o canto da semana pronto, o lacre toca o canto (compor de novo só na semana seguinte) -->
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

        <MentorSheet @recorded="loadEntries().catch(() => undefined)" />
      </div>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import ChroniclesFlames from '~/features/chronicles/components/ChroniclesFlames.vue';
import ChroniclesLife from '~/features/chronicles/components/ChroniclesLife.vue';
import MentorSheet from '~/features/chronicles/components/MentorSheet.vue';
import WaxSealButton from '~/features/chronicles/components/WaxSealButton.vue';
import { BARD_VERSE, KIND_LABEL, useChronicles } from '~/features/chronicles/composables/useChronicles';

const {
  entries,
  memories,
  generatingBard,
  bardNote,
  mouth,
  singing,
  songLine,
  song,
  tuning,
  loadEntries,
  generateBard,
  toggleSong,
} = useChronicles();
const onlyMemories = ref(false);
const shownEntries = computed(() => (onlyMemories.value ? memories.value : entries.value));
</script>

<style scoped src="~/features/chronicles/chronicles-room.css"></style>
