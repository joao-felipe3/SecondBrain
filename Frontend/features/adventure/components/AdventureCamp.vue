<template>
  <!-- acampamento da pausa: a conversa da cena, depois a escolha e o resultado -->
  <section v-if="view?.quest && view.camp" class="camp" aria-label="Acampamento">
    <header class="camp-head">
      <h3>{{ view.camp.scene?.title ?? 'Acampamento' }}</h3>
      <span>{{ region.name }} {{ Math.min(view.focusDone, view.length) }}/{{ view.length }}</span>
      <button
        type="button"
        class="camp-btn camp-btn--quiet"
        @click="
          showMap = !showMap;
          talk = null;
        "
      >
        {{ showMap ? 'Fechar mapa' : 'Mapa' }}
      </button>
      <button v-if="destiny" type="button" class="camp-btn" @click="showDestiny = true">
        Mapa de Destinos
      </button>
    </header>

    <!-- por cima de tudo: a trilha precisa de mais largura do que o cartão do acampamento tem -->
    <Teleport to="body">
      <div
        v-if="showDestiny && destiny"
        class="camp-destiny"
        role="dialog"
        aria-label="Mapa de Destinos"
        @click.self="showDestiny = false"
      >
        <div class="camp-destiny-sheet">
          <button type="button" class="camp-btn" @click="showDestiny = false">Fechar destinos</button>
          <DestinyMap
            :run="destiny"
            :steps="destinySteps"
            :title="view.ending?.title"
            :bonds="forest ? undefined : bonds"
          />
        </div>
      </div>
    </Teleport>

    <div class="camp-body">
      <!-- a volta para casa, no lugar do acampamento: a mesma em qualquer final e sem toque nenhum -->
      <PartnerImage
        v-if="partner && goingHome && !showMap"
        class="camp-home"
        :partner="partner"
        part="ending"
      />
      <CampScene
        v-else-if="!showMap"
        :cast="cast"
        :speaker="speaker"
        :familiar="familiar"
        :unseen="unseen"
        :partner="partnerManifest"
        :partner-talks="!!partnerLine || talk !== null"
      />

      <div class="camp-side">
        <div v-if="showMap">
          <CampaignMap :region="regionIndex" :max-zoom="2" />
          <AdventureMap :view="view" />
          <section v-if="mapNotes.length" class="camp-notes" :aria-label="`Recados de ${partner!.name}`">
            <PartnerImage class="camp-face" :partner="partner!" part="portrait" />
            <ul>
              <li v-for="note in mapNotes" :key="note.place">
                <strong>{{ note.place }}:</strong> {{ note.text }}
              </li>
            </ul>
          </section>
          <section v-if="partner && talksHeard" class="camp-talks">
            <PartnerTalk
              v-if="talk !== null"
              :key="talk"
              :partner="partner"
              :chapter="talk"
              @done="talk = null"
              @close="talk = null"
            />
            <template v-else>
              <h4>Conversas com {{ partner.name }}</h4>
              <div class="camp-choices">
                <button
                  v-for="n in talksHeard"
                  :key="n"
                  type="button"
                  class="camp-btn camp-btn--quiet"
                  @click="talk = n - 1"
                >
                  {{ PARTNER_CHAPTERS[n - 1]!.title }}
                </button>
              </div>
            </template>
          </section>
          <AdventurePlaces />
        </div>

        <div v-else-if="line" class="camp-talk" :class="`is-${line.who}`">
          <img
            v-if="face"
            :key="line.who"
            class="camp-face"
            :class="{ 'is-unseen': unseen }"
            :src="face"
            alt=""
          />
          <div class="camp-say" aria-live="polite">
            <strong v-if="SPEAKERS[line.who].name" class="camp-name">
              {{ SPEAKERS[line.who].name }}
            </strong>
            <p>{{ line.text }}</p>
          </div>
        </div>

        <div v-if="!showMap && talking" class="camp-choices">
          <button type="button" class="camp-btn" @click="next">Continuar ▸</button>
          <button type="button" class="camp-btn camp-btn--quiet" @click="hearAll">Pular conversa</button>
        </div>

        <template v-else-if="!showMap">
          <p class="camp-loot">{{ loot }}</p>

          <p v-if="view.decision?.omen" class="camp-omen" :class="{ 'is-lit': view.lampLit }">
            <strong v-if="view.lampLit">Vislumbre:</strong>
            {{ view.decision.omen }}
          </p>

          <p v-if="view.decision?.weighty" class="camp-weighty">Decisão importante</p>

          <div v-if="view.decision" class="camp-choices">
            <button
              v-for="option in view.decision.options"
              :key="option.id"
              type="button"
              class="camp-btn"
              :disabled="busy || !option.available"
              @click="
                confirmSkip = false;
                decide(option.id);
              "
            >
              {{ option.label }}
              <small v-if="option.herbs"
                >{{ option.herbs > 0 ? '+' : '' }}{{ option.herbs }} ervas</small
              >
              <small v-if="option.stock"
                >{{ option.stock > 0 ? '+' : '' }}{{ option.stock }} {{ region.stock }}</small
              >
              <small v-if="option.risky">dado {{ option.target }}+</small>
              <small v-else-if="option.risky === false">sem risco</small>
            </button>
            <button type="button" class="camp-btn camp-btn--quiet" :disabled="busy" @click="skip">
              {{ confirmSkip ? 'Entregar a escolha à guilda' : 'Deixar passar' }}
            </button>
            <p v-if="confirmSkip" class="camp-omen">
              Isso entrega a escolha à guilda e pode custar um companheiro. Decida agora, ou confirme
              tocando de novo.
            </p>
            <button
              v-if="!view.lampLit"
              type="button"
              class="camp-btn camp-btn--quiet"
              :disabled="busy || view.herbs < LAMP_COST"
              @click="lightLamp"
            >
              Acender a lamparina ({{ LAMP_COST }} ervas)
            </button>
          </div>

          <div v-else-if="view.camp.outcome" class="camp-outcome" role="status">
            <p>
              <strong v-if="decider">{{ decider }} decidiu.</strong>
              <strong v-if="view.camp.outcome.roll">Dado: {{ view.camp.outcome.roll }}.</strong>
              {{ view.camp.outcome.text }}
            </p>
            <p v-if="view.camp.outcome.remembers" class="camp-remembers">
              {{ view.camp.outcome.remembers }}
            </p>
          </div>

          <PartnerTalk
            v-if="partner && partnerLine && talk !== null"
            :partner="partner"
            :chapter="talk"
            @done="finishTalk"
            @close="talk = null"
          />
          <div v-else-if="partner && partnerLine" class="camp-talk camp-partner">
            <PartnerImage class="camp-face" :partner="partner" part="portrait" />
            <div class="camp-say">
              <strong class="camp-name">{{ partner.name }}</strong>
              <p>{{ partnerLine }}</p>
              <button
                v-if="nextTalk !== null"
                type="button"
                class="camp-btn camp-btn--quiet camp-chat"
                @click="talk = nextTalk"
              >
                Conversar com {{ partner.name }}
              </button>
            </div>
          </div>

          <p v-if="ending" class="camp-loot">Relíquia: {{ ending.relic }}</p>

          <div v-if="!view.decision && (view.lampHelps || view.nextRegion)" class="camp-choices">
            <button
              v-if="view.lampHelps"
              type="button"
              class="camp-btn camp-btn--quiet"
              :disabled="busy || view.herbs < LAMP_COST"
              @click="lightLamp"
            >
              Acender a lamparina ({{ LAMP_COST }} ervas)
            </button>
            <button
              v-if="view.nextRegion"
              type="button"
              class="camp-btn"
              :disabled="busy"
              @click="moveOn"
            >
              Seguir para {{ REGIONS[view.nextRegion].to }}
            </button>
          </div>
        </template>
      </div>
    </div>

    <footer class="camp-bag">
      <span class="camp-item">
        <img :src="HERB_ICON" alt="" width="24" height="19" />
        Ervas: {{ view.herbs }}{{ view.herbCap ? `/${view.herbCap}` : '' }}
      </span>
      <span v-if="view.stockCap" class="camp-item">
        {{ stockName }}: {{ view.stock }}/{{ view.stockCap }}
      </span>
      <span class="camp-item">
        <img :src="POTION_ICON" alt="" width="18" height="23" />
        Poções: {{ view.potions }}
      </span>
      <button type="button" class="camp-btn" :disabled="busy || view.herbs < POTION_COST" @click="brew">
        Preparar poção ({{ POTION_COST }})
      </button>
      <button type="button" class="camp-btn" :disabled="busy || view.potions < 1" @click="drink">
        Beber poção
      </button>
      <span v-for="bond in bonds" :key="bond.name" class="camp-item camp-bond">
        <span class="camp-bond-icon" :style="{ '--i': bond.level }" aria-hidden="true" />
        {{ bond.name }}: {{ BOND_NAMES[bond.level] }}
      </span>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import CampScene from '~/features/adventure/components/CampScene.vue';
import PartnerImage from '~/features/hero/components/PartnerImage.vue';
import { campCast, CAMP_SEATS, personOf } from '~/features/adventure/composables/campCast';
import {
  PARTNER_HOME_LINE,
  PARTNER_MAP_NOTES,
  partnerLineFor,
  usePartnerCharacter,
} from '~/features/adventure/composables/usePartnerCharacter';
import {
  openChapters,
  PARTNER_CHAPTERS,
  partnerReaction,
} from '~/features/adventure/composables/partnerStory';
import PartnerTalk from '~/features/adventure/components/PartnerTalk.vue';
import { familiarFor } from '~/features/adventure/composables/useForestStage';
import AdventurePlaces from '~/features/adventure/components/AdventurePlaces.vue';
import AdventureMap from '~/features/adventure/components/AdventureMap.vue';
import { useAdventure, type RegionId } from '~/features/adventure/composables/useAdventure';
import { REGIONS, regionOf } from '~/features/adventure/composables/regions';
import { SPEAKERS } from '~/features/adventure/composables/speakers';
import { notify } from '~/composables/ui/useNotice';
import CampaignMap from '~/features/hero/components/CampaignMap.vue';
import DestinyMap from '~/features/hero/components/DestinyMap.vue';
import { REGION_DESTINY } from '~/features/hero/composables/regionDestiny';
import { BOND_NAMES, type DestinyRun, type ForestMark } from '~/features/hero/composables/destinyMap';

const HERB_ICON = '/sprites/adventure/erva-mana.png';
const POTION_ICON = '/sprites/adventure/pocao.png';
// os mesmos custos das regras do servidor, que são quem decide
const LAMP_COST = 3;
const POTION_COST = 3;
// Nara é só uma voz na névoa até alguém ir atrás dela: o retrato aparece em silhueta
const NARA_HEARD_DECISION = 'voice';
// Gloin só conta como laço depois que aparece nas Minas
const GLOIN_MET_AT = 9;
// e Korga e Pip, no Pântano
const PIP_MET_AT = 11;
// e o arquivista e Ivo, nas Ruínas
const IVO_MET_AT = 11;
// Bram só entra na história neste foco; antes dele não há laço para mostrar
const BRAM_MET_AT = 7;
// na Floresta, laços e Mapa de Destinos são da história de doze focos; a de oito não os tem
const STORY_WITH_BONDS = 12;
const LAST_REGION: RegionId = 'salao';

const { view, busy, heard, load, decide, lightLamp, brew, drink, travel, hearPartner } = useAdventure();
const { partner, manifest: partnerManifest, load: loadPartner } = usePartnerCharacter();
const showMap = ref(false);
const confirmSkip = ref(false);
// decisão importante: o primeiro toque só avisa, o segundo entrega
function skip() {
  if (view.value?.decision?.weighty && !confirmSkip.value) {
    confirmSkip.value = true;
    return;
  }
  confirmSkip.value = false;
  decide(null);
}
const showDestiny = ref(false);

/** o final só entra na conversa do acampamento que fechou a região */
const ending = computed(() => {
  const data = view.value;
  return data?.camp && data.camp.focus === data.length ? data.ending : null;
});

const bonds = computed(() => {
  const data = view.value;
  if (!data) return [];
  if (data.region && data.region !== 'forest') {
    const { gloin = 0, korga = 0, pip = 0, arquivista = 0, ivo = 0 } = data.bonds;
    const mines = data.region === 'mines';
    const withNara = ['nara', 'nara-resgatada', 'nara-voltou'].some((mark) => data.marks.includes(mark));
    const met = (at: number) => data.focusDone >= at;
    // Korga e Pip chegam no Pântano e seguem com a guilda
    const orc =
      data.region === 'ruins' || data.region === 'salao' || (data.region === 'swamp' && met(PIP_MET_AT));
    const scholars = data.region === 'salao' || (data.region === 'ruins' && met(IVO_MET_AT));
    return [
      { name: 'Bram', level: data.bonds.bram },
      ...(withNara ? [{ name: 'Nara', level: data.bonds.nara }] : []),
      ...(!mines || met(GLOIN_MET_AT) ? [{ name: 'Gloin', level: gloin }] : []),
      ...(orc
        ? [
            { name: 'Korga', level: korga },
            { name: 'Pip', level: pip },
          ]
        : []),
      ...(scholars
        ? [
            { name: 'Arquivista', level: arquivista },
            { name: 'Ivo', level: ivo },
          ]
        : []),
    ];
  }
  if (data.length !== STORY_WITH_BONDS) return [];
  return [
    ...(data.focusDone >= BRAM_MET_AT ? [{ name: 'Bram', level: data.bonds.bram }] : []),
    ...(data.marks.includes('nara') ? [{ name: 'Nara', level: data.bonds.nara }] : []),
  ];
});

const region = computed(() => regionOf(view.value?.region));
const stockName = computed(() => (region.value.stock ?? '').replace(/^./, (c) => c.toUpperCase()));

async function moveOn() {
  const to = view.value?.nextRegion;
  await travel();
  // o acampamento fecha com a viagem: o aviso diz o que acontece agora
  if (to && view.value?.region === to)
    notify(`Você seguiu para ${REGIONS[to].to}. O próximo foco com quest começa a história.`);
}

/** o Mapa de Destinos abre quando a região termina, e continua à mão depois */
const forest = computed(() => !view.value?.region || view.value.region === 'forest');
const regionIndex = computed(() => Object.keys(REGIONS).indexOf(view.value?.region ?? 'forest'));
const destinySteps = computed(() => {
  const id = view.value?.region;
  return id && id !== 'forest' ? REGION_DESTINY[id] : undefined;
});
const destiny = computed<DestinyRun | null>(() => {
  const data = view.value;
  if (!data?.ending || (forest.value && data.length !== STORY_WITH_BONDS)) return null;
  const { bram, nara } = data.bonds;
  return {
    marks: data.marks as ForestMark[],
    bonds: data.marks.includes('nara') ? { bram, nara } : { bram },
  };
});

const loot = computed(() => {
  const data = view.value;
  if (!data?.camp) return '';
  const stock = data.camp.stockGained ?? 0;
  if (stock > 0) {
    const found = data.camp.herbsGained;
    return `+${stock} de ${region.value.stock}${found > 0 ? ` e +${found} ervas de mana` : ''}`;
  }
  const { herbsGained } = data.camp;
  // quem sabe se ficou erva para trás é o servidor: a bolsa pode ter esvaziado depois do saque
  const { bagFull } = data.camp;
  if (herbsGained <= 0)
    return bagFull ? 'Bolsa cheia: nenhuma erva nova coube' : 'Nenhuma erva nova desta vez';
  return `+${herbsGained} ervas de mana${bagFull ? ' (o resto não coube)' : ''}`;
});

const decider = computed(() => {
  const who = view.value?.camp?.outcome?.decider;
  return who ? SPEAKERS[who].name : null;
});
const lines = computed(() => [
  ...(view.value?.camp?.scene?.lines ?? []),
  ...(ending.value?.lines ?? []),
]);
const campKey = computed(
  () => `${view.value?.camp?.focus ?? 0} ${view.value?.camp?.scene?.lines[0]?.text ?? ''}`,
);
/** quantas falas já passaram neste acampamento; vale para o painel e para a tela de foco */
const index = computed(() => {
  const at = heard.value.camp === campKey.value ? heard.value.line : 0;
  return Math.max(0, Math.min(at, lines.value.length - 1));
});
const line = computed(() => lines.value[index.value] ?? null);
const face = computed(() => line.value && SPEAKERS[line.value.who].portrait);
const talking = computed(() => index.value < lines.value.length - 1);
const unseen = computed(
  () => line.value?.who === 'nara' && view.value?.camp?.decision === NARA_HEARD_DECISION,
);

const cast = computed(() =>
  campCast(
    lines.value.map((said) => said.who),
    bonds.value,
    line.value?.who,
    partner.value ? CAMP_SEATS - 1 : CAMP_SEATS,
  ),
);
/** só fala quando a história já terminou e nada espera resposta: não custa um toque nem atrapalha uma escolha */
const partnerLine = computed(() => {
  const camp = view.value?.camp;
  if (!partner.value || !camp || talking.value || view.value?.decision) return '';
  if (goingHome.value) return PARTNER_HOME_LINE;
  return (
    partnerReaction(view.value!, !!ending.value) ??
    partnerLineFor(partner.value.lines, camp.focus, view.value?.region ?? 'forest')
  );
});

/** a conversa aberta: a próxima, no acampamento, ou uma já ouvida, no mapa */
const talk = ref<number | null>(null);
const talksHeard = computed(() => Math.min(view.value?.partnerTalks ?? 0, PARTNER_CHAPTERS.length));
const nextTalk = computed(() =>
  view.value && talksHeard.value < openChapters(view.value) ? talksHeard.value : null,
);
// só conta como ouvida a que chegou ao fim; se o servidor não responder, ela continua à espera
async function finishTalk() {
  const heardNow = talk.value;
  talk.value = null;
  if (heardNow !== null) await hearPartner(heardNow + 1);
}
/** a campanha acabou e a história já falou tudo */
const goingHome = computed(
  () =>
    !!partner.value?.art.ending &&
    !!ending.value &&
    view.value?.region === LAST_REGION &&
    !talking.value &&
    !view.value.decision,
);
/** um recado por região terminada */
const mapNotes = computed(() => {
  if (!partner.value) return [];
  const done = regionIndex.value + (view.value?.ending ? 1 : 0);
  return (Object.keys(REGIONS) as RegionId[])
    .slice(0, done)
    .map((id) => ({ place: REGIONS[id].name, text: PARTNER_MAP_NOTES[id] }));
});
const speaker = computed(() => personOf(line.value?.who));
const familiar = computed(() => familiarFor(view.value?.region ?? 'forest', view.value?.marks));

watch(campKey, () => (talk.value = null));

function go(to: number) {
  heard.value = { camp: campKey.value, line: to };
}
const next = () => go(index.value + 1);
const hearAll = () => go(lines.value.length - 1);

// o servidor abre o acampamento logo depois de gravar a sessão: pergunta de novo por alguns segundos
let timers: number[] = [];
onMounted(() => {
  void load();
  void loadPartner();
  timers = [1500, 5000].map((ms) => window.setTimeout(() => void load(), ms));
});
onBeforeUnmount(() => timers.forEach((id) => window.clearTimeout(id)));
</script>

<style scoped>
.camp {
  box-sizing: border-box;
  width: 100%;
  padding: 0.8rem 1.1rem;
  overflow-y: auto;
  border: 2px solid #8a6231;
  border-radius: 12px;
  color: #3a1d0a;
  background: linear-gradient(180deg, #f6e7c4, #e9d2a0);
  box-shadow:
    0 0 0 3px rgba(10, 6, 4, 0.7),
    0 14px 40px rgba(0, 0, 0, 0.5);
  text-align: left;
}
.camp-head,
.camp-bag {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}
.camp-head h3 {
  margin: 0;
  font-family: 'IM Fell English SC', Georgia, serif;
}
.camp-head span,
.camp-bag {
  font-size: 0.82rem;
}
.camp-item {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
}
.camp-item img {
  image-rendering: pixelated;
}
.camp-bag {
  justify-content: flex-start;
  margin-top: 0.6rem;
  padding-top: 0.5rem;
  border-top: 1px solid rgba(90, 58, 28, 0.35);
}
/* a cena de um lado e a conversa do outro; sem largura, uma embaixo da outra */
.camp-body {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 0 1rem;
}
.camp-body > :deep(.camp-scene) {
  flex: 1 1 380px;
}
.camp-side {
  flex: 1 1 300px;
  min-width: 0;
}
.camp-talk {
  display: flex;
  align-items: center;
  gap: 0.9rem;
  min-height: 112px;
  margin: 0.5rem 0;
}
.camp-face {
  flex: none;
  width: clamp(64px, 10vh, 104px);
  aspect-ratio: 1;
  border: 2px solid #8a6231;
  border-radius: 10px;
  background: radial-gradient(circle at 50% 35%, #7a5230, #2b190d);
  object-fit: cover;
  animation: camp-enter 0.25s ease-out;
}
.camp-partner {
  min-height: 0;
}
.camp-partner .camp-face {
  width: 64px;
  image-rendering: pixelated;
}
.camp-partner .camp-say p {
  font-size: 1rem;
}
.camp-home {
  flex: 1 1 380px;
  max-width: calc(34vh * 16 / 9);
  min-width: 240px;
  margin: 0.4rem auto 0;
  aspect-ratio: 16 / 9;
  border: 2px solid #8a6231;
  border-radius: 10px;
  image-rendering: pixelated;
  animation: camp-home 2.5s ease-out;
}
.camp-notes {
  display: flex;
  align-items: flex-start;
  gap: 0.7rem;
  margin: 0.5rem 0;
}
.camp-notes .camp-face {
  width: 48px;
  image-rendering: pixelated;
}
.camp-notes ul {
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 0.9rem;
  line-height: 1.45;
}
.camp-talks h4 {
  margin: 0.5rem 0 0.3rem;
  font-size: 0.9rem;
}
.camp-chat {
  margin-top: 0.4rem;
}
.camp-say {
  min-width: 0;
}
.camp-face.is-unseen {
  filter: brightness(0.15);
}
.camp-say p {
  margin: 0.2rem 0 0;
  font-size: 1.1rem;
  line-height: 1.4;
}
.camp-name {
  font-family: 'IM Fell English SC', Georgia, serif;
  color: #7c2a0e;
}
.camp-talk.is-narrador .camp-say p {
  font-style: italic;
}
.camp-outcome {
  margin: 0.5rem 0;
  line-height: 1.4;
}
.camp-outcome p {
  margin: 0.2rem 0;
}
.camp-remembers {
  color: #7c2a0e;
  font-style: italic;
}
.camp-weighty {
  margin: 0;
  font-size: 0.75rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #e8b04a;
}
.camp-omen {
  margin: 0.3rem 0 0.5rem;
  font-style: italic;
  line-height: 1.4;
}
.camp-omen.is-lit {
  padding: 0.35rem 0.6rem;
  border-left: 3px solid #c8861e;
  background: rgba(255, 214, 110, 0.35);
}
.camp-destiny {
  position: fixed;
  inset: 0;
  z-index: 9500;
  display: flex;
  overflow-y: auto;
  padding: 1rem;
  background: rgba(10, 6, 4, 0.82);
}
.camp-destiny-sheet {
  width: min(1200px, 100%);
  margin: auto;
  text-align: right;
}
.camp-destiny-sheet > .camp-btn {
  position: sticky;
  top: 0;
  z-index: 1;
  margin-bottom: 0.5rem;
}
.camp-destiny-sheet :deep(.destiny-frame) {
  text-align: left;
}
.camp-bond-icon {
  width: 24px;
  height: 24px;
  background: url('/sprites/map/lacos.webp') calc(var(--i) * -24px) 0 / 120px 24px;
  image-rendering: pixelated;
}
.camp-loot {
  margin: 0.3rem 0;
  font-weight: 700;
}
.camp-choices {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.camp-btn {
  padding: 0.35rem 0.75rem;
  border: 1px solid #5a3a1c;
  border-radius: 8px;
  color: #f6e7c4;
  background: #5a3a1c;
  cursor: pointer;
}
.camp-btn small {
  margin-left: 0.35rem;
  opacity: 0.85;
}
.camp-btn--quiet {
  color: #3a1d0a;
  background: transparent;
}
.camp-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
@keyframes camp-home {
  from {
    opacity: 0;
  }
}
@keyframes camp-enter {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .camp-home,
  .camp-face {
    animation: none;
  }
}
</style>
