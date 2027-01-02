<!--
  Um lugar do Quarto aberto no celular. Por enquanto a folha mostra o mesmo conteúdo das abas do computador; a Pesquisa
  mora dentro de Presentes e de Encontros, que é para onde o resultado dela vai.
-->
<template>
  <PhoneAcademyPage
    :title="TITLES[place] || person.displayName"
    :sub="place === 'map' ? 'o que você já sabe' : `com ${person.displayName}`"
    :art="ARTS[place]"
    back-label="Voltar ao Quarto"
    @close="$emit('close')"
  >
    <template v-if="canResearch" #top>
      <PhoneAcademySeg
        v-model="part"
        :options="[
          { id: 'main', label: TITLES[place] },
          { id: 'research', label: 'Pesquisar' },
        ]"
        :label="TITLES[place]"
      />
    </template>
    <div class="room-place">
      <PrivateRoomTabsPanel
        :active-tab="part === 'research' ? 'research' : place"
        :active-person="person"
        :vault="vault"
      />
    </div>
  </PhoneAcademyPage>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import PhoneAcademyPage, { type LeafArt } from '~/features/academy/components/PhoneAcademyPage.vue';
import PhoneAcademySeg from '~/features/academy/components/PhoneAcademySeg.vue';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import type { RoomPlace } from '../phoneRoom';
import type { RelationshipPersonItem } from '../relationships.types';
import PrivateRoomTabsPanel from './PrivateRoomTabsPanel.vue';

const props = defineProps<{
  vault: ReturnType<typeof useRelationshipsVault>;
  person: RelationshipPersonItem;
  place: RoomPlace;
}>();
defineEmits<{ close: [] }>();

const part = ref<'main' | 'research'>('main');
const canResearch = computed(
  () => props.person.role === 'partner' && ['gifts', 'dates'].includes(props.place),
);

const TITLES: Record<RoomPlace, string> = {
  capture: 'Assuntos',
  map: '',
  care: 'Cuidado',
  gifts: 'Presentes',
  dates: 'Encontros',
  journal: 'Diário',
};
const ARTS: Record<RoomPlace, LeafArt> = {
  capture: 'room-letters',
  map: 'room-person',
  care: 'room-care',
  gifts: 'room-gifts',
  dates: 'room-dates',
  journal: 'room-journal',
};
</script>

<style scoped>
/* o conteúdo do computador foi feito para fundo escuro: aqui ele fica sobre a madeira */
.room-place {
  flex: 1 0 auto;
  margin: -12px -14px -24px;
  padding: 12px 10px 26px;
  background:
    linear-gradient(#1a0a04d9, #1a0a04d9),
    url(/imagens/phone/plank.webp) center / 300px;
  color: #f4ead6;
}
</style>
