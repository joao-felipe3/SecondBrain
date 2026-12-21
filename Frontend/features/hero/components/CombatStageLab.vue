<template>
  <!-- Bancada do palco do combate (só no /hero-lab): um combate de mentira para julgar escala, cenário e golpes -->
  <section class="stage-lab" aria-label="Palco do combate">
    <h2>Palco do combate</h2>
    <div class="lab-buttons" aria-label="Estilo do palco">
      <button type="button" :class="{ on: view === 'room' }" @click="view = 'room'">Sala inteira</button>
      <button type="button" :class="{ on: view === 'panel' }" @click="view = 'panel'">
        Como no foco
      </button>
      <button type="button" :class="{ on: view === 'screen' }" @click="view = 'screen'">
        Tela do foco
      </button>
      <button type="button" :class="{ on: view === 'herbs' }" @click="view = 'herbs'">
        Colheita na floresta
      </button>
      <button type="button" :class="{ on: view === 'pixellab' }" @click="view = 'pixellab'">
        PixelLab (prova)
      </button>
      <button type="button" :class="{ on: view === 'map' }" @click="view = 'map'">
        Mapa da campanha
      </button>
      <button type="button" :class="{ on: view === 'destiny' }" @click="view = 'destiny'">
        Mapa de Destinos
      </button>
    </div>
    <div v-if="view === 'pixellab'" class="lab-buttons" aria-label="Ampliação, cena e herói da prova">
      <button
        v-for="z in [2, 3]"
        :key="z"
        type="button"
        :class="{ on: labZoom === z }"
        @click="labZoom = z"
      >
        ×{{ z }}
      </button>
      <button
        v-for="(label, id) in LAB_SCENES"
        :key="id"
        type="button"
        :class="{ on: labScene === id }"
        @click="labScene = id"
      >
        {{ label }}
      </button>
      <button
        v-for="(label, id) in LAB_HEROES"
        :key="id"
        type="button"
        :class="{ on: labHero === id }"
        @click="dress(id)"
      >
        {{ label }}
      </button>
    </div>
    <template v-if="view === 'pixellab'">
      <div class="lab-buttons" aria-label="Chapéu e familiar">
        <button
          v-for="(label, id) in LAB_HATS"
          :key="id"
          type="button"
          :class="{ on: labHat === id }"
          @click="wear(id)"
        >
          {{ label }}
        </button>
        <button
          v-for="(label, id) in LAB_FAMILIARS"
          :key="id"
          type="button"
          :class="{ on: labFamiliar === id }"
          @click="labFamiliar = id"
        >
          {{ label }}
        </button>
      </div>
      <div class="lab-buttons" aria-label="Personagens da história">
        <button
          v-for="(person, id) in STORY_PEOPLE"
          :key="id"
          type="button"
          :class="{ on: labPerson === id }"
          @click="meet(id)"
        >
          {{ person.name }}
        </button>
      </div>
    </template>
    <div v-if="view === 'map'" class="lab-buttons" aria-label="Região e herói do mapa">
      <button
        v-for="(region, i) in REGIONS"
        :key="region.id"
        type="button"
        :class="{ on: mapRegion === i }"
        @click="mapRegion = i"
      >
        {{ region.label }}
      </button>
      <button
        v-for="id in MAP_HEROES"
        :key="id"
        type="button"
        :class="{ on: mapHero === id }"
        @click="mapHero = id"
      >
        {{ LAB_HEROES[id] }}
      </button>
    </div>
    <div v-else-if="view === 'destiny'" class="lab-buttons" aria-label="Campanha de exemplo">
      <button
        v-for="(_, name) in SAMPLE_RUNS"
        :key="name"
        type="button"
        :class="{ on: destinyRun === name }"
        @click="destinyRun = String(name)"
      >
        {{ name }}
      </button>
    </div>
    <template v-else>
      <div class="lab-buttons">
        <button
          v-for="type in MONSTER_TYPES"
          :key="type"
          type="button"
          :class="{ on: monster === type && !newFoe && !labPerson }"
          @click="pick(type)"
        >
          {{ MONSTER_ACTORS[type].label }}
        </button>
        <button
          v-for="(label, id) in view === 'pixellab' ? LAB_FOES : {}"
          :key="id"
          type="button"
          :class="{ on: newFoe === id }"
          @click="pick('goblin', id)"
        >
          {{ label }}
        </button>
        <button
          v-if="view === 'pixellab'"
          type="button"
          :class="{ on: labEcho }"
          :aria-pressed="labEcho"
          @click="labEcho = !labEcho"
        >
          Eco da Névoa
        </button>
      </div>
      <div class="lab-buttons">
        <button
          v-for="s in STATES"
          :key="s"
          type="button"
          :class="{ on: state === s }"
          @click="setState(s)"
        >
          {{ s }}
        </button>
      </div>
      <div class="lab-buttons">
        <button type="button" @click="hit(false)">Golpe</button>
        <button type="button" @click="hit(true)">Crítico</button>
        <button type="button" @click="interrupt">Interrupção</button>
        <button type="button" @click="flowMoment">Momento: Fluxo</button>
        <button type="button" @click="shieldMoment">Momento: Escudo</button>
        <button type="button" @click="screenArena?.showMoment('crit')">Momento: Crítico</button>
        <button type="button" @click="screenArena?.showMoment('opening')">Momento: Abertura</button>
        <button type="button" @click="defeat">Derrota</button>
        <button type="button" @click="pick(monster, newFoe)">Reiniciar</button>
      </div>
    </template>
    <div v-if="view === 'room'" class="stage-frame is-wide">
      <PixelArena />
    </div>
    <div v-else-if="view === 'screen'" class="stage-frame is-screen">
      <PixelArena
        ref="screenArena"
        cover
        focus-sprites
        new-art
        background="/sprites/scenes/trilha-px.webp"
      />
    </div>
    <div v-else-if="view === 'herbs'" class="stage-frame is-screen">
      <PixelArena
        cover
        focus-sprites
        background="/sprites/adventure/floresta-foco.webp"
        quest="gather"
      />
    </div>
    <PixelLabArena
      v-else-if="view === 'pixellab'"
      :max-zoom="labZoom"
      :scene="labScene"
      :hero="labHero"
      :new-foe="newFoe"
      :echo="labEcho"
      :hat="labHat"
      :familiar="labFamiliar"
      :person="labPerson"
    />
    <CampaignMap v-else-if="view === 'map'" :region="mapRegion" :hero="mapHero" />
    <DestinyMap v-else-if="view === 'destiny'" :run="SAMPLE_RUNS[destinyRun]!" />
    <div v-else class="stage-frame">
      <CombatStage />
    </div>
  </section>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import CampaignMap from '~/features/hero/components/CampaignMap.vue';
import CombatStage from '~/features/hero/components/CombatStage.vue';
import DestinyMap from '~/features/hero/components/DestinyMap.vue';
import PixelArena from '~/features/hero/components/PixelArena.vue';
import PixelLabArena from '~/features/hero/components/PixelLabArena.vue';
import { REGIONS } from '~/features/hero/composables/campaignRoute';
import { SAMPLE_RUNS } from '~/features/hero/composables/destinyMap';
import { MONSTER_ACTORS, type MonsterType } from '~/features/hero/composables/monsterActors';
import {
  FAMILIARS,
  HATS,
  STORY_PEOPLE,
  type FamiliarId,
  type HatId,
  type StoryPersonId,
} from '~/features/hero/composables/storyPeople';
import { useCombatStore, type CombatFsmState } from '~/stores/combat';

const MONSTER_TYPES = Object.keys(MONSTER_ACTORS) as MonsterType[];
const STATES: CombatFsmState[] = ['IDLE', 'CHARGING', 'FLOW_STATE', 'INTERRUPTED'];
const MAX_HP = 200;

const combat = useCombatStore();
const monster = ref<MonsterType>('goblin');
const state = ref<CombatFsmState>('CHARGING');
const hp = ref(MAX_HP);
const view = ref<'room' | 'panel' | 'screen' | 'herbs' | 'pixellab' | 'map' | 'destiny'>('room');
// os monstros das regiões novas só existem na prova: por baixo, o combate de mentira é o do goblin
const LAB_FOES = {
  kobold: 'Kobold do Retoque',
  dorn: 'Dorn, o Capataz de Ferro',
  sapo: 'Sapo Lanceiro',
  fogo: 'Fogo-fátuo',
  morga: 'Morga, a Bruxa do Lodo',
  armadura: 'Armadura Oca',
  livro: 'Livro Faminto',
  escriba: 'O Escriba Sem Rosto',
};
const newFoe = ref<keyof typeof LAB_FOES | ''>('');
const labZoom = ref(3);
const labEcho = ref(false);
const LAB_SCENES = {
  'trilha-px': 'Trilha',
  'acampamento-px': 'Acampamento goblin',
  'floresta-px': 'Trilha antiga',
  'floresta-chefe-px': 'Acampamento antigo',
  'minas-px': 'Minas',
  'forja-px': 'Forja do Dorn',
  'pantano-px': 'Pântano',
  'bruxa-px': 'Casa da Morga',
  'cabana-korga-px': 'Cabana da Korga',
  'cabana-morga-px': 'Cabana por dentro',
  'patio-px': 'Ruínas',
  'biblioteca-px': 'Biblioteca',
  'estrada-px': 'Estrada na névoa',
  'salao-px': 'Salão Vazio',
  'pausa-px': 'Acampamento da pausa',
  'arvore-px': 'Árvore dos Nomes',
  'orvalho-px': 'Vila de Orvalho',
  'orvalho-mudo-px': 'Orvalho sem badalo',
  'ponte-px': 'Ponte',
  'ponte-caida-px': 'Ponte caída',
};
const labScene = ref<keyof typeof LAB_SCENES>('trilha-px');
const LAB_HEROES = {
  'aprendiz-pl': 'Herói novo',
  'escudeiro-pl': 'Escudeiro',
  'aventureiro-pl': 'Aventureiro',
  'veterano-pl': 'Veterano',
  'lendario-pl': 'Lendário',
  'mago-pl': 'Mago (teste)',
  'ladino-pl': 'Ladino (teste)',
  'guardiao-pl': 'Guardião (teste)',
  'aprendiz-px': 'Herói atual',
};
const labHero = ref<keyof typeof LAB_HEROES>('aprendiz-pl');
const LAB_HATS: Record<HatId | '', string> = { '': 'Sem chapéu', ...HATS };
const labHat = ref<HatId | ''>('');
const LAB_FAMILIARS: Record<FamiliarId | '', string> = { '': 'Sem familiar', ...FAMILIARS };
const labFamiliar = ref<FamiliarId | ''>('');
const labPerson = ref<StoryPersonId | ''>('');
// o mapa só tem o rosto dos heróis novos
const MAP_HEROES = ['aprendiz-pl', 'escudeiro-pl'] as const;
const mapHero = ref<(typeof MAP_HEROES)[number]>('aprendiz-pl');
const mapRegion = ref(0);
const destinyRun = ref('Duas cadeiras');

function apply() {
  combat.applySnapshot({
    userId: 'lab',
    taskId: 'lab-task',
    projectId: null,
    entityId: `lab-${monster.value}`,
    state: state.value,
    dps: 4,
    flowThresholdMinutes: 16,
    energyLevel: 60,
    energyRisk: 'normal',
    focusedSeconds: 0,
    damageDealt: MAX_HP - hp.value,
    interruptionCount: 0,
    focusKind: 'focus',
    startedAt: null,
    interruptedAt: null,
    entity: {
      id: `lab-${monster.value}`,
      taskId: 'lab-task',
      narrativeTitle: MONSTER_ACTORS[monster.value].label,
      kind: monster.value === 'boss' ? 'boss' : 'minion',
      monsterType: monster.value,
      maxHp: MAX_HP,
      currentHp: hp.value,
      status: hp.value === 0 ? 'defeated' : 'active',
    },
  });
}

/** os chapéus foram feitos para os heróis novos: um tira o outro */
function dress(hero: keyof typeof LAB_HEROES) {
  labHero.value = hero;
  if (hero === 'aprendiz-px') labHat.value = '';
}

function wear(hat: HatId | '') {
  labHat.value = hat;
  if (hat && labHero.value === 'aprendiz-px') labHero.value = 'aprendiz-pl';
}

/** o encontro começa na cena da região da pessoa; escolher um monstro volta à luta */
function meet(person: StoryPersonId) {
  labPerson.value = person;
  labScene.value = STORY_PEOPLE[person].scene;
}

function pick(type: MonsterType, as: keyof typeof LAB_FOES | '' = '') {
  // no acampamento da pausa não há luta: quem sai de uma conversa ali volta à trilha
  if (labPerson.value && labScene.value === 'pausa-px') labScene.value = 'trilha-px';
  labPerson.value = '';
  monster.value = type;
  newFoe.value = as;
  hp.value = MAX_HP;
  apply();
}

function setState(s: CombatFsmState) {
  state.value = s;
  apply();
}

function hit(crit: boolean) {
  const damage = crit ? 30 : 4 + Math.round(Math.random() * 6);
  hp.value = Math.max(0, hp.value - damage);
  if (crit) {
    combat.applyCriticalStrike({
      userId: 'lab',
      entityId: `lab-${monster.value}`,
      taskId: 'lab-task',
      source: 'checklist-step',
      damage,
      currentHp: hp.value,
      maxHp: MAX_HP,
      defeated: hp.value === 0,
    });
  } else {
    combat.applyDamage({ damage, dps: 4, state: state.value, currentHp: hp.value, maxHp: MAX_HP });
  }
}

/** o aquecimento vira Flow, como no foco de verdade */
const screenArena = ref<InstanceType<typeof PixelArena> | null>(null);

function flowMoment() {
  setState('CHARGING');
  setState('FLOW_STATE');
}

/** o Escudo de Concentração segura a interrupção: o dia novo no snapshot é o sinal */
function shieldMoment() {
  combat.noteShield(`lab-${Date.now()}`);
}

function interrupt() {
  state.value = 'INTERRUPTED';
  combat.applyInterrupted({
    userId: 'lab',
    taskId: 'lab-task',
    entityId: `lab-${monster.value}`,
    reason: 'lab',
    interruptionCount: 1,
    at: new Date().toISOString(),
  });
}

function defeat() {
  hp.value = 0;
  apply();
}

// o palco pede o estado ao servidor ao montar; o combate de mentira entra depois, por cima
let firstApply: ReturnType<typeof setTimeout> | undefined;
onMounted(() => (firstApply = setTimeout(apply, 600)));
// sem isto, sair da tela antes levaria o combate de mentira para o resto do app
onBeforeUnmount(() => clearTimeout(firstApply));
</script>

<style scoped>
.stage-lab {
  margin: 16px 0;
}
.stage-frame {
  max-width: 420px;
}
.stage-frame.is-wide {
  max-width: 1080px;
}
.stage-frame.is-screen :deep(.pixel-arena-frame) {
  height: 100%;
}
.stage-frame.is-screen {
  max-width: none;
  aspect-ratio: 16 / 9;
}
.lab-buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 6px 0;
}
.lab-buttons button.on {
  font-weight: 700;
  text-decoration: underline;
}
</style>
