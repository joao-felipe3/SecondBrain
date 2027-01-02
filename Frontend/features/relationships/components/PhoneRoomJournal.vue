<!-- Diário: os momentos em linha do tempo, as reflexões e o que os dois combinaram. -->
<template>
  <PhoneAcademyPage
    title="Diário"
    sub="só você lê"
    art="room-journal"
    back-label="Voltar ao Quarto"
    @close="$emit('close')"
  >
    <template #top>
      <PhoneAcademySeg
        v-model="part"
        label="Diário"
        :options="[
          { id: 'moments', label: 'Momentos' },
          { id: 'reflect', label: 'Reflexões' },
          { id: 'pacts', label: 'Combinados' },
        ]"
      />
    </template>

    <template v-if="part === 'moments'">
      <ol v-if="shown.length" class="time">
        <li v-for="item in shown" :key="item.id">
          <button type="button" @click="openId = item.id">
            <small>{{ shortDate(item.date) }} · {{ dayName(item.date) }}</small>
            <strong v-if="item.title">{{ item.title }}</strong>
            <img
              v-if="item.photoDataUrl"
              class="rp-photo"
              :src="item.photoDataUrl"
              :alt="item.photoCaption || item.title || 'Foto do momento'"
            />
            <span>{{ item.text }}</span>
          </button>
        </li>
      </ol>
      <div v-else class="lf-blank">
        <PhoneRoomMedal name="journal" />
        <p>
          <strong>O diário está em branco</strong>Um dia bom, com suas palavras e uma foto se quiser.
        </p>
      </div>
      <button
        v-if="shown.length"
        type="button"
        class="lf-plain album"
        :disabled="busy"
        @click="vault.exportMomentsAlbum(person.id)"
      >
        Guardar tudo num álbum
      </button>
    </template>

    <template v-else-if="part === 'reflect'">
      <ul class="rp-list">
        <PhoneRoomRow
          v-for="item in REFLECTIONS"
          :key="item.id"
          :icon="item.id === 'weekly' ? 'leaf' : item.id === 'my_side' ? 'person' : 'eye'"
          :title="item.title"
          :line="item.line"
          @open="writing = item.id"
        />
      </ul>
      <template v-if="reflections.length">
        <h3 class="lf-heading">
          O que você escreveu<small>{{ reflections.length }}</small>
        </h3>
        <ul class="rp-list">
          <PhoneRoomRow
            v-for="item in reflections"
            :key="item.id"
            :title="reflectionTitle(item.kind)"
            :line="excerpt(item)"
            @open="openId = item.id"
          />
        </ul>
      </template>
    </template>

    <template v-else>
      <section v-if="due" class="rp-now">
        <p class="rp-kicker">Hora de rever juntos</p>
        <button type="button" class="rp-main" @click="openId = due.id">
          <strong>{{ due.title }}</strong>
          <small>Combinado em {{ shortDate(due.agreedDate) }}. Ainda funciona para os dois?</small>
        </button>
        <PhoneRoomPactReview :vault="vault" :pact="due" />
      </section>
      <template v-if="pacts.length">
        <h3 class="lf-heading">Valendo</h3>
        <ul class="rp-list">
          <PhoneRoomRow
            v-for="item in pacts"
            :key="item.id"
            icon="pact"
            :title="item.title"
            :tag="item.status === 'needs_change' ? 'Precisa mudar' : ''"
            :line="item.reviewDate ? `rever em ${shortDate(item.reviewDate)}` : 'sem data para rever'"
            @open="openId = item.id"
          />
        </ul>
      </template>
      <div v-if="!due && !pacts.length" class="lf-blank">
        <PhoneRoomMedal name="journal" />
        <p>
          <strong>Nenhum combinado</strong>
          O que vocês acertaram. Ao rever, a pergunta é só se ainda funciona.
        </p>
      </div>
      <button v-if="retired.length" type="button" class="rp-line" @click="pastOpen = true">
        <PhoneRoomMedal name="journal" />
        <span><strong>Encerrados</strong>{{ retired.length }} que não fazem mais sentido</span>
        <i aria-hidden="true">›</i>
      </button>
    </template>

    <template v-if="part !== 'reflect'" #foot>
      <button
        type="button"
        class="lf-go"
        :data-action="part === 'moments' ? 'new-moment' : 'new-pact'"
        @click="adding = true"
      >
        {{ part === 'moments' ? 'Novo momento' : 'Novo combinado' }}
      </button>
    </template>

    <template v-if="adding">
      <PhoneRoomMomentSheet
        v-if="part === 'moments'"
        :vault="vault"
        :person="person"
        @close="adding = false"
      />
      <PhoneRoomPactSheet v-else :vault="vault" :person="person" @close="adding = false" />
    </template>
    <PhoneRoomReflect
      v-else-if="writing"
      :vault="vault"
      :person="person"
      :kind="writing"
      @close="writing = null"
    />
    <PhoneRoomPast
      v-else-if="pastOpen && !openId"
      :vault="vault"
      title="Encerrados"
      icon="pact"
      :items="retired"
      @open="openId = $event"
      @close="pastOpen = false"
    />
    <PhoneRoomSheet
      v-if="openMoment"
      :vault="vault"
      :title="openMoment.title || 'Momento'"
      remove="Apagar momento"
      @close="openId = null"
      @remove="erase(vault.deleteMoment)"
    >
      <div class="rp-read">
        <p class="lf-small">{{ longDay(openMoment.date) }}</p>
        <img
          v-if="openMoment.photoDataUrl"
          class="rp-photo is-whole"
          :src="openMoment.photoDataUrl"
          :alt="openMoment.photoCaption || 'Foto do momento'"
        />
        <p v-if="openMoment.photoCaption" class="lf-small">{{ openMoment.photoCaption }}</p>
        <p>{{ openMoment.text }}</p>
      </div>
    </PhoneRoomSheet>
    <PhoneRoomSheet
      v-else-if="openReflection"
      :vault="vault"
      :title="reflectionTitle(openReflection.kind)"
      remove="Apagar reflexão"
      @close="openId = null"
      @remove="erase(vault.deleteReflection)"
    >
      <div class="rp-read">
        <p class="lf-small">{{ longDay(openReflection.date) }}</p>
        <div v-for="item in answersOf(openReflection, person.displayName)" :key="item.label">
          <h3>{{ item.label }}</h3>
          <p>{{ item.text }}</p>
        </div>
      </div>
    </PhoneRoomSheet>
    <PhoneRoomSheet
      v-else-if="openPact"
      :vault="vault"
      :title="openPact.title"
      remove="Apagar combinado"
      @close="openId = null"
      @remove="erase(vault.deleteAgreement)"
    >
      <div class="rp-read">
        <p v-if="openPact.details">{{ openPact.details }}</p>
        <p class="lf-small">
          Combinado em {{ shortDate(openPact.agreedDate) }}
          <template v-if="openPact.reviewDate">
            · rever em {{ shortDate(openPact.reviewDate) }}</template
          >
        </p>
      </div>
      <PhoneRoomPactReview
        v-if="openPact.status !== 'retired'"
        :vault="vault"
        :pact="openPact"
        can-postpone
        @done="openId = null"
      />
    </PhoneRoomSheet>
  </PhoneAcademyPage>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import PhoneAcademyPage from '~/features/academy/components/PhoneAcademyPage.vue';
import PhoneAcademySeg from '~/features/academy/components/PhoneAcademySeg.vue';
import type { useRelationshipsVault } from '../composables/useRelationshipsVault';
import type { ReflectionKind, ReflectionView } from '../journal.types';
import { shortDate } from '../phoneRoom';
import { REFLECTIONS, answersOf, dayName, reflectionTitle, upperFirst } from '../phoneRoomPlaces';
import type { RelationshipPersonItem } from '../relationships.types';
import PhoneRoomMedal from './PhoneRoomMedal.vue';
import PhoneRoomMomentSheet from './PhoneRoomMomentSheet.vue';
import PhoneRoomPactReview from './PhoneRoomPactReview.vue';
import PhoneRoomPactSheet from './PhoneRoomPactSheet.vue';
import PhoneRoomPast from './PhoneRoomPast.vue';
import PhoneRoomReflect from './PhoneRoomReflect.vue';
import PhoneRoomRow from './PhoneRoomRow.vue';
import PhoneRoomSheet from './PhoneRoomSheet.vue';

const props = defineProps<{
  vault: ReturnType<typeof useRelationshipsVault>;
  person: RelationshipPersonItem;
}>();
defineEmits<{ close: [] }>();

const { moments, reflections, agreements, busy } = props.vault;
const part = ref<'moments' | 'reflect' | 'pacts'>('moments');
const adding = ref(false);
const pastOpen = ref(false);
const writing = ref<ReflectionKind | null>(null);

/** o mais novo em cima, também logo depois de guardar um dia antigo */
const shown = computed(() => [...moments.value].sort((a, b) => b.date.localeCompare(a.date)));
const longDay = (date: string) => `${upperFirst(dayName(date))}, ${shortDate(date)}/${date.slice(0, 4)}`;
const excerpt = (item: ReflectionView) =>
  [shortDate(item.date), answersOf(item, props.person.displayName)[0]?.text.slice(0, 60)]
    .filter(Boolean)
    .join(' · ');

const due = computed(() => agreements.value.find((item) => item.dueForReview) ?? null);
const pacts = computed(() =>
  agreements.value.filter((item) => item.status !== 'retired' && item !== due.value),
);
const retired = computed(() =>
  agreements.value
    .filter((item) => item.status === 'retired')
    .map((item) => ({
      id: item.id,
      title: item.title,
      line: `Combinado em ${shortDate(item.agreedDate)}`,
    })),
);

const openId = ref<string | null>(null);
const openMoment = computed(() => moments.value.find((item) => item.id === openId.value) ?? null);
const openReflection = computed(
  () => reflections.value.find((item) => item.id === openId.value) ?? null,
);
const openPact = computed(() => agreements.value.find((item) => item.id === openId.value) ?? null);
async function erase(remove: (id: string) => Promise<unknown>) {
  if (await remove(openId.value!)) openId.value = null;
}
</script>

<style scoped>
.time {
  position: relative;
  display: grid;
  flex: none;
  gap: 6px;
  padding-left: 22px;
}
.time::before {
  content: '';
  position: absolute;
  top: 12px;
  bottom: 8px;
  left: 6px;
  width: 2px;
  background: #c9a46a;
}
.time li {
  position: relative;
}
.time li::before {
  content: '';
  position: absolute;
  top: 10px;
  left: -20.5px;
  width: 9px;
  height: 9px;
  transform: rotate(45deg);
  background: linear-gradient(135deg, #d8452f, #7d170d);
  box-shadow: 0 0 0 1.5px #c99748;
}
.time button {
  display: grid;
  gap: 2px;
  width: 100%;
  padding: 4px 0;
  color: inherit;
  text-align: left;
}
.time small {
  color: #6d4c2c;
  font-size: 0.755rem;
}
.time strong {
  font-size: 0.9rem;
  font-weight: 600;
  line-height: 1.3;
  overflow-wrap: anywhere;
}
.time span {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  line-clamp: 3;
  font-size: 0.82rem;
  line-height: 1.42;
  overflow-wrap: anywhere;
}
.time img {
  height: 128px;
  margin: 5px 0 4px;
}
.is-whole {
  object-fit: contain;
}
.album {
  flex: none;
}

@media (max-height: 780px) {
  .time img {
    height: 96px;
  }
}
</style>
