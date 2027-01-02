<!-- O Quarto no celular: a capa trancada, a tela de quem está aberto, os lugares dele e as folhas que sobem do pé. -->
<template>
  <div>
    <PhoneRoomGate
      v-if="!person || vault.freshRecoveryCode.value"
      :vault="vault"
      @first-person="show('person')"
    />
    <template v-else>
      <PhoneRoomPlace
        v-if="place"
        :vault="vault"
        :person="person"
        :place="place"
        @close="place = null"
      />
      <PhoneRoomHome
        v-else
        :vault="vault"
        :person="person"
        :support="Boolean(vault.safetyNotice.value?.triggered)"
        @pick="pick"
        @add="show('person')"
        @vault="show('vault')"
        @lock="vault.lockVault('Você trancou o diário.')"
        @note="show('note')"
        @contact="show('contact')"
        @support="show('support')"
        @open="place = $event"
      />
      <PhoneHouseNote v-if="!sheet" :sources="[vault]" />
    </template>

    <template v-if="vault.vaultToken.value">
      <PhoneRoomPersonSheet v-if="sheet === 'person'" :vault="vault" @close="sheet = null" />
      <template v-if="person">
        <PhoneRoomNoteSheet
          v-if="sheet === 'note'"
          :vault="vault"
          :person="person"
          :start="carried"
          @close="closeNote"
        />
        <PhoneRoomPersonSheet
          v-else-if="sheet === 'contact'"
          :vault="vault"
          :person="person"
          @close="sheet = null"
        />
        <PhoneRoomVault
          v-else-if="sheet === 'vault'"
          :vault="vault"
          :person="person"
          @close="sheet = null"
        />
      </template>
      <PhoneAcademyBottom
        v-if="support"
        title="Segurança vem em primeiro lugar"
        close-text="Fechar"
        @close="sheet = null"
      >
        <p class="lf-text">{{ support.message }}</p>
        <ul class="lf-list">
          <li v-for="item in support.resources" :key="item.name">
            <p class="lf-item">
              <strong>{{ item.name }}</strong>
              <span class="lf-small">{{ item.contact }}. {{ item.note }}</span>
            </p>
            <a v-if="phoneOf(item.contact)" class="lf-plain" :href="`tel:${phoneOf(item.contact)}`">
              Ligar {{ phoneOf(item.contact) }}
            </a>
          </li>
        </ul>
      </PhoneAcademyBottom>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoomDraft } from '~/composables/useRoomDraft';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import PhoneHouseNote from '~/features/home/components/PhoneHouseNote.vue';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import type { RoomPlace } from '../phoneRoom';
import PhoneRoomGate from './PhoneRoomGate.vue';
import PhoneRoomHome from './PhoneRoomHome.vue';
import PhoneRoomNoteSheet from './PhoneRoomNoteSheet.vue';
import PhoneRoomPersonSheet from './PhoneRoomPersonSheet.vue';
import PhoneRoomPlace from './PhoneRoomPlace.vue';
import PhoneRoomVault from './PhoneRoomVault.vue';

type Sheet = 'note' | 'person' | 'contact' | 'vault' | 'support';

const props = defineProps<{ vault: ReturnType<typeof useRelationshipsVault> }>();

// as referências do cofre, não cópias
const { error, freshRecoveryCode, vaultToken, safetyNotice } = props.vault;

const person = computed(() => (vaultToken.value ? props.vault.activePerson.value : null));
const place = ref<RoomPlace | null>(null);
const sheet = ref<Sheet | null>(null);
function show(next: Sheet) {
  error.value = null;
  sheet.value = next;
}

const support = computed(() => (sheet.value === 'support' ? safetyNotice.value : null));
/** "Ligue 180 (24h)" vira 180 */
const phoneOf = (contact: string) => /\b1\d\d\b/.exec(contact)?.[0] ?? null;

async function pick(personId: string) {
  try {
    await props.vault.loadUnlockedData(personId);
  } catch {
    error.value = 'A página não carregou. Confira a conexão.';
  }
}

const carried = ref('');
function closeNote() {
  carried.value = '';
  // o aviso de segurança pode ter tomado o lugar da folha enquanto salvava
  if (sheet.value === 'note') sheet.value = null;
}

// quem veio da captura de fora já encontra a folha aberta com o texto
const ready = computed(() => Boolean(person.value && !freshRecoveryCode.value));
watch(
  ready,
  (now) => {
    if (!now) return;
    const text = useRoomDraft().take();
    if (text === null) return;
    carried.value = text;
    show('note');
  },
  { immediate: true },
);

watch(
  () => safetyNotice.value,
  (notice) => {
    if (notice?.triggered) sheet.value = 'support';
  },
);

// trancado, nada do que estava aberto volta sozinho
watch(
  () => vaultToken.value,
  (token) => {
    if (token) return;
    place.value = null;
    sheet.value = null;
    carried.value = '';
  },
);
</script>
