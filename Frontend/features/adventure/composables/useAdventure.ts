// Aventura (Fase 10): a campanha vem pronta do servidor (`/adventure`); aqui só se lê e se manda a escolha.
import { computed, ref } from 'vue';
import { notify } from '~/composables/ui/useNotice';
import { useApiFetch } from '~/composables/useApiFetch';
import { currentCharacter } from '~/composables/useCharacter';
import { getUserId } from '~/composables/utils/userId';

export type QuestKind = 'gather' | 'hunt';

export type RegionId = 'forest' | 'mines' | 'swamp' | 'ruins' | 'salao';

export type Speaker =
  | 'narrador'
  | 'agda'
  | 'brasa'
  | 'rapaz'
  | 'tome'
  | 'irma'
  | 'goblin'
  | 'bram'
  | 'nara'
  | 'grolm'
  | 'gloin'
  | 'dorn'
  | 'mineira'
  | 'mineiro'
  | 'kobold'
  | 'voz'
  | 'fiapo'
  | 'korga'
  | 'pip'
  | 'morga'
  | 'sapo'
  | 'barqueiro'
  | 'fogo'
  | 'arquivista'
  | 'ivo'
  | 'portico'
  | 'escriba'
  | 'aldren'
  | 'lio';

export interface DialogueLine {
  who: Speaker;
  text: string;
}

export interface CampOption {
  id: string;
  label: string;
  herbs: number;
  /** minério que a opção custa (negativo) ou rende */
  stock?: number;
  /** só vem preenchido com a lamparina acesa */
  risky: boolean | null;
  target: number | null;
  available: boolean;
}

export interface AdventurePlace {
  id: string;
  region: RegionId;
  title: string;
  status: 'locked' | 'open' | 'here' | 'done';
  hint: string | null;
}

export interface AdventureView {
  /** os lugares antigos já conhecidos */
  places?: AdventurePlace[];
  /** a região do lugar que está sendo visitado */
  outing?: RegionId | null;
  region: RegionId;
  /** vem preenchida quando a região terminou e há para onde seguir */
  nextRegion: RegionId | null;
  stock: number;
  /** nulo nas regiões sem minério */
  stockCap: number | null;
  /** há algo que só a lamparina acesa mostra no próximo foco */
  lampHelps: boolean;
  focusDone: number;
  length: number;
  herbs: number;
  /** o que cabe na bolsa; nulo é sem limite */
  herbCap: number | null;
  potions: number;
  marks: string[];
  bonds: {
    bram: number;
    nara: number;
    gloin?: number;
    korga?: number;
    pip?: number;
    arquivista?: number;
    ivo?: number;
  };
  lampLit: boolean;
  /** quantas conversas com o personagem querido já foram ouvidas nesta campanha */
  partnerTalks?: number;
  /** um por foco; sem nome enquanto a névoa cobre */
  stops: { focus: number; title: string | null }[];
  quest: { kind: QuestKind; taskId: string } | null;
  camp: {
    focus: number;
    herbsGained: number;
    stockGained?: number;
    /** alguma erva ficou para trás por falta de espaço */
    bagFull?: boolean;
    /** a decisão que este acampamento abriu, mesmo depois de respondida */
    decision?: string | null;
    scene: { title: string; lines: DialogueLine[]; boss: boolean } | null;
    outcome: {
      text: string;
      roll: number | null;
      success: boolean;
      /** quem decidiu, se a pausa foi pulada */
      decider: 'brasa' | 'bram' | 'nara' | 'gloin' | 'korga' | 'pip' | 'arquivista' | 'ivo' | null;
      /** "X vai se lembrar disso" */
      remembers: string | null;
    } | null;
  } | null;
  /** `omen`: o vislumbre da lamparina, ou o que se vê sem ela */
  decision: { id: string; weighty?: boolean; omen: string | null; options: CampOption[] } | null;
  ending: {
    id: string;
    title?: string;
    relic: string;
    companions: string[];
    lines: DialogueLine[];
  } | null;
}

const view = ref<AdventureView | null>(null);
const busy = ref(false);
/** até que fala o jogador já ouviu, por acampamento (um achado tem vários no mesmo foco) */
const heard = ref({ camp: '', line: 0 });
/** muda no começo e no fim de cada ação: a leitura que cruzou com uma delas pode vir atrasada e é descartada */
let actions = 0;

/** só para testes */
export function resetAdventureState() {
  view.value = null;
  busy.value = false;
  heard.value = { camp: '', line: 0 };
}

export function useAdventure() {
  const { get, post } = useApiFetch();
  /** Modo minimalista (jogo desligado): a aventura some das telas e o próximo foco sai sem quest. */
  const off = computed(() => currentCharacter.value?.status === 'disabled');
  const shown = computed(() => (off.value ? null : view.value));

  /** A aventura é um extra: se o servidor não responder, o foco segue sem ela. */
  async function load() {
    const before = actions;
    try {
      const data = await get<AdventureView>(`/adventure/state/${getUserId()}`);
      if (data && before === actions) view.value = data;
    } catch {
      // sem acampamento desta vez
    }
  }

  async function send(path: string, body?: unknown) {
    busy.value = true;
    actions++;
    try {
      const data = await post<AdventureView>(`/adventure/${path}`, body);
      if (data) view.value = data;
    } catch (error) {
      notify((error as Error)?.message || 'A aventura não respondeu. Tente de novo.');
    } finally {
      actions++;
      busy.value = false;
    }
  }

  /** Chamado ao iniciar o foco: sem escolha, a tarefa deixa de ter quest e o foco roda como antes. */
  async function setQuest(kind: QuestKind | '', taskId: string) {
    const user = getUserId();
    if (kind && !off.value) return send(`quest/${user}`, { kind, taskId });
    // a quest escolhida antes pode não ter sido lida ainda
    if (!view.value) await load();
    if (view.value?.quest) await send(`quest/${user}/clear`);
  }

  return {
    view: shown,
    off,
    busy,
    heard,
    load,
    setQuest,
    decide: (optionId: string | null) => send(`decision/${getUserId()}`, { optionId }),
    lightLamp: () => send(`lamp/${getUserId()}`),
    travel: () => send(`travel/${getUserId()}`),
    goTo: (placeId: string | null) => send(`place/${getUserId()}`, { placeId }),
    hearPartner: (chapter: number) => send(`partner-talk/${getUserId()}`, { chapter }),
    brew: () => send(`potion/${getUserId()}/brew`),
    drink: () => send(`potion/${getUserId()}/drink`),
  };
}
