import type {
  BondChange,
  Bonds,
  BossOutcome,
  CampaignState,
  Check,
  Companion,
  Decision,
  DecisionId,
  DecisionOption,
  Deed,
  DialogueLine,
  Ending,
  EndingId,
  FocusScene,
  Mark,
  MarkRule,
  QuestKind,
  Random,
  SceneVariant,
  StoryVersion,
} from '../adventure.types';
import { CURRENT_STORY, forestOf } from '../content/forest';
import { rollD20 } from './dice.util';
import { herbsForFocus } from './loot.util';

const MAX_BOND = 4;

export interface DecisionResult {
  state: CampaignState;
  text: string;
  /** número tirado no d20, quando houve risco */
  roll: number | null;
  success: boolean;
  /** quem decidiu, se a pausa foi pulada */
  decider: 'brasa' | 'bram' | null;
  /** "X vai se lembrar disso", nas escolhas com retorno garantido */
  remembers: string | null;
}

export interface Camp {
  focus: number;
  /** ervas que couberam na bolsa */
  herbsGained: number;
  /** alguma erva ficou para trás por falta de espaço */
  bagFull: boolean;
  scene: { title: string; lines: DialogueLine[]; boss: boolean } | null;
  decision: DecisionId | null;
  bossOutcome: BossOutcome | null;
  ending: Ending | null;
}

export function newCampaign(version: StoryVersion = CURRENT_STORY): CampaignState {
  const { startingHerbs, startingBonds } = forestOf(version).tuning;
  return {
    version,
    focusDone: 0,
    herbs: startingHerbs,
    potions: 0,
    marks: [],
    bonds: { ...startingBonds },
    pendingDecision: null,
    lampLit: false,
  };
}

/** O que não cabe na bolsa fica para trás. */
function addHerbs(state: CampaignState, delta: number): number {
  const cap = forestOf(state.version).tuning.herbCap ?? Infinity;
  return Math.max(0, Math.min(cap, state.herbs + delta));
}

const addMark = (marks: Mark[], mark?: Mark): Mark[] =>
  mark && !marks.includes(mark) ? [...marks, mark] : marks;

function addBonds(bonds: Bonds, ...changes: (BondChange | undefined)[]): Bonds {
  const next = { ...bonds };
  for (const change of changes) {
    for (const [who, delta] of Object.entries(change ?? {}) as [Companion, number][]) {
      next[who] = Math.min(MAX_BOND, Math.max(0, next[who] + delta));
    }
  }
  return next;
}

function matches(rule: MarkRule | undefined, marks: Mark[]): boolean {
  if (!rule) return true;
  if (typeof rule === 'string') return marks.includes(rule);
  const has = (mark: Mark) => marks.includes(mark);
  return (!rule.any || rule.any.some(has)) && !rule.none?.some(has);
}

export function pickVariant(scene: FocusScene, marks: Mark[]): SceneVariant {
  return scene.variants.find((v) => matches(v.when, marks)) ?? scene.variants[0];
}

function decisionOf(state: CampaignState): Decision | null {
  const id = state.pendingDecision;
  return id ? (forestOf(state.version).decisions[id] ?? null) : null;
}

function herbsOf(state: CampaignState, option: DecisionOption): number {
  const other = option.herbsWith;
  return other && state.marks.includes(other.mark) ? other.herbs : (option.herbs ?? 0);
}

function targetOf(state: CampaignState, { help, target }: Check): number {
  return help && state.bonds[help.bond] >= help.atLeast ? target - help.by : target;
}

/** Uma opção só aparece como possível se houver ervas para pagá-la. */
export function canChoose(state: CampaignState, decision: Decision, optionId: string): boolean {
  const option = decision.options.find((o) => o.id === optionId);
  return !!option && state.herbs + herbsOf(state, option) >= 0;
}

/** Rola o dado, se houver, e grava as ervas, a marca e os laços. */
function perform(state: CampaignState, deed: Deed, herbs: number, random: Random) {
  const { check } = deed;
  const roll = check ? rollD20(random) : null;
  const success = !check || roll! >= targetOf(state, check);
  const fail = success ? undefined : check?.onFail;
  const earned = deed.markNeedsSuccess && !success ? undefined : deed.mark;
  return {
    state: {
      ...state,
      pendingDecision: null,
      lampLit: false,
      herbs: addHerbs(state, herbs + (fail?.herbs ?? 0)),
      marks: addMark(addMark(state.marks, earned), fail?.mark),
      bonds: addBonds(state.bonds, deed.bonds, success ? check?.onPass?.bonds : undefined),
    },
    text: fail?.text ?? deed.text,
    roll,
    success,
  };
}

/** `optionId` nulo é a pausa pulada: quem está junto decide, e nada é tirado. */
export function resolveDecision(
  state: CampaignState,
  optionId: string | null,
  random: Random,
): DecisionResult {
  const decision = decisionOf(state);
  if (!decision) throw new Error('Não há decisão pendente.');

  if (optionId === null) {
    const { skip } = decision;
    return { ...perform(state, skip, 0, random), decider: skip.decider ?? null, remembers: null };
  }
  const option = decision.options.find((o) => o.id === optionId);
  if (!option || !canChoose(state, decision, optionId)) {
    throw new Error(`Opção indisponível: ${optionId}`);
  }
  return {
    ...perform(state, option, herbsOf(state, option), random),
    decider: null,
    remembers: option.remembers ?? null,
  };
}

export function endingFor(version: StoryVersion, marks: Mark[]): EndingId {
  const together = forestOf(version).twoChairs.every((rule) => matches(rule, marks));
  return together ? 'two-chairs' : 'empty-chair';
}

const endingExtras = (version: StoryVersion, id: EndingId, marks: Mark[]) =>
  (forestOf(version).endings[id].also ?? []).filter((extra) => matches(extra.when, marks));

/** O final contado com os trechos que as marcas abriram. */
export function tellEnding(version: StoryVersion, id: EndingId, marks: Mark[]): Ending {
  const { companions, title, relic, hook, lines } = forestOf(version).endings[id];
  const extras = endingExtras(version, id, marks).flatMap((extra) => extra.lines);
  return { id, companions, title, relic, ...(hook ? { hook } : {}), lines: [...lines, ...extras] };
}

/** O fim da região também mexe nos laços: quem foi poupado da verdade descobre. */
function closeRegion(state: CampaignState): { bonds: Bonds; ending: Ending } {
  const { version, marks } = state;
  const id = endingFor(version, marks);
  const found = endingExtras(version, id, marks).map((extra) => extra.bonds);
  return {
    bonds: addBonds(state.bonds, forestOf(version).endings[id].bonds, ...found),
    ending: tellEnding(version, id, marks),
  };
}

/** A cena do foco com tudo o que as marcas abrem nela. */
function stageScene(scene: FocusScene, marks: Mark[]) {
  const variant = pickVariant(scene, marks);
  const extras = (scene.also ?? []).filter((extra) => matches(extra.when, marks));
  return {
    boss: variant.boss,
    decision: variant.boss?.decision ?? scene.decision ?? null,
    herbs: variant.herbs ?? 0,
    extraHerbs: extras.reduce((sum, extra) => sum + (extra.herbs ?? 0), 0),
    shown: {
      title: scene.title,
      lines: [...variant.lines, ...extras.flatMap((extra) => extra.lines)],
      boss: !!scene.boss,
    },
  };
}

/**
 * Um foco concluído: rende o saque e abre o acampamento. Decisão que ficou sem resposta conta como pulada, para nada
 * se acumular. Depois do último foco da região, só o saque continua.
 */
export function completeFocus(
  previous: CampaignState,
  quest: QuestKind,
  random: Random,
): { state: CampaignState; camp: Camp } {
  const base = previous.pendingDecision ? resolveDecision(previous, null, random).state : previous;
  const { scenes, tuning } = forestOf(base.version);
  const focus = base.focusDone + 1;
  const scene = scenes.find((s) => s.focus === focus);
  const staged = scene ? stageScene(scene, base.marks) : null;

  const loot = Math.max(0, herbsForFocus(quest, random) + (staged?.herbs ?? 0));
  const found = loot + (staged?.extraHerbs ?? 0);
  const state: CampaignState = {
    ...base,
    focusDone: focus,
    herbs: addHerbs(base, found),
    marks: addMark(base.marks, staged?.boss?.mark),
    pendingDecision: staged?.decision ?? null,
  };
  const closing = focus === tuning.length ? closeRegion(state) : null;

  return {
    state: closing ? { ...state, bonds: closing.bonds } : state,
    camp: {
      focus,
      herbsGained: state.herbs - base.herbs,
      bagFull: state.herbs - base.herbs < found,
      scene: staged?.shown ?? null,
      decision: state.pendingDecision,
      bossOutcome: staged?.boss?.outcome ?? null,
      ending: closing?.ending ?? null,
    },
  };
}

export function brewPotion(state: CampaignState): CampaignState {
  const { potionCost } = forestOf(state.version).tuning;
  if (state.herbs < potionCost) throw new Error('Ervas insuficientes.');
  return { ...state, herbs: state.herbs - potionCost, potions: state.potions + 1 };
}

/** A lamparina acesa mostra o risco da próxima escolha; apaga quando a escolha é feita. */
export function lightLamp(state: CampaignState): CampaignState {
  if (state.lampLit) return state;
  const { lampCost } = forestOf(state.version).tuning;
  if (state.herbs < lampCost) throw new Error('Ervas insuficientes.');
  return { ...state, herbs: state.herbs - lampCost, lampLit: true };
}

/** O que a tela recebe da decisão pendente: a dificuldade do dado só aparece com a lamparina,
 * que também troca a hesitação de Brasa pelo vislumbre.
 */
export function viewDecision(state: CampaignState) {
  const decision = decisionOf(state);
  if (!decision) return null;
  return {
    id: decision.id,
    omen: (state.lampLit ? decision.omen?.lit : decision.omen?.dark) ?? null,
    options: decision.options.map((o) => ({
      id: o.id,
      label: o.label,
      herbs: herbsOf(state, o),
      risky: state.lampLit ? !!o.check : null,
      target: state.lampLit && o.check ? targetOf(state, o.check) : null,
      available: canChoose(state, decision, o.id),
    })),
  };
}

const SPEAKER_NAMES: Partial<Record<DialogueLine['who'], string>> = { nara: 'Nara', bram: 'Bram' };

/** O epílogo em texto corrido, para a crônica: a narração como está e as falas com o nome de quem falou. */
export function endingStory(ending: Ending): string {
  const told = ending.lines.map((l) => {
    const name = SPEAKER_NAMES[l.who];
    return name ? `${name}: "${l.text}"` : l.text;
  });
  return [...told, ...(ending.hook ? [ending.hook] : [])].join(' ');
}

/** Os lugares do mapa, um por foco: o nome só aparece onde a névoa já se dissipou. */
export function mapStops(state: CampaignState) {
  return forestOf(state.version).scenes.map((scene) => ({
    focus: scene.focus,
    title: scene.focus <= state.focusDone ? scene.title : null,
  }));
}

/** Parte do mapa sem névoa, de 0 a 1; o que foi revelado não volta a se cobrir. */
export function revealedShare(state: CampaignState): number {
  return Math.min(1, state.focusDone / forestOf(state.version).tuning.length);
}
