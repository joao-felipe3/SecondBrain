import type {
  BondChange,
  Bonds,
  BossOutcome,
  CampaignState,
  Check,
  Companion,
  Decider,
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
  RegionContent,
  RegionId,
  SceneVariant,
  SideQuest,
  Storylet,
  StoryVersion,
} from '../adventure.types';
import { CURRENT_STORY } from '../content/forest';
import { PLACE_DECISIONS } from '../content/places.content';
import { contentOf } from '../content/regions';
import { rollD20 } from './dice.util';
import { echoOf, MAX_RETURNS } from './echo.util';
import { herbsForFocus } from './loot.util';
import { placeOf } from './places.util';

const MAX_BOND = 4;
const MAX_QUALITY = 4;

export interface DecisionResult {
  state: CampaignState;
  text: string;
  /** número tirado no d20, quando houve risco */
  roll: number | null;
  success: boolean;
  /** quem decidiu, se a pausa foi pulada */
  decider: Decider | null;
  /** "X vai se lembrar disso", nas escolhas com retorno garantido */
  remembers: string | null;
}

export interface Camp {
  focus: number;
  /** ervas que couberam na bolsa */
  herbsGained: number;
  /** alguma erva ficou para trás por falta de espaço */
  bagFull: boolean;
  /** minério que coube, nas regiões que o têm */
  stockGained?: number;
  scene: { title: string; lines: DialogueLine[]; boss: boolean } | null;
  decision: DecisionId | null;
  bossOutcome: BossOutcome | null;
  ending: Ending | null;
}

export function newCampaign(version: StoryVersion = CURRENT_STORY): CampaignState {
  const { startingHerbs, startingBonds } = contentOf({ version }).tuning;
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
export function addHerbs(state: CampaignState, delta: number): number {
  const cap = contentOf(state).tuning.herbCap ?? Infinity;
  return Math.max(0, Math.min(cap, state.herbs + delta));
}

function addStock(state: CampaignState, delta: number): number {
  const cap = contentOf(state).tuning.stock?.cap ?? 0;
  return Math.max(0, Math.min(cap, (state.stock ?? 0) + delta));
}

/** A campanha passa à região seguinte: marcas e laços vão junto, o recurso começa vazio. */
export function enterRegion(state: CampaignState, region: RegionId): CampaignState {
  const bonds = { ...contentOf({ ...state, region }).tuning.startingBonds, ...state.bonds };
  return {
    ...state,
    region,
    bonds,
    focusDone: 0,
    stock: 0,
    enough: 0,
    word: 0,
    memory: 0,
    ribbons: {},
    pendingDecision: null,
    lampLit: false,
    answers: state.answers ?? {},
    seen: [],
    side: null,
    outing: null,
  };
}

const addMark = (marks: Mark[], mark?: Mark): Mark[] =>
  mark && !marks.includes(mark) ? [...marks, mark] : marks;

function addBonds(bonds: Bonds, ...changes: (BondChange | undefined)[]): Bonds {
  const next = { ...bonds };
  for (const change of changes) {
    for (const [who, delta] of Object.entries(change ?? {}) as [Companion, number][]) {
      next[who] = Math.min(MAX_BOND, Math.max(0, (next[who] ?? 0) + delta));
    }
  }
  return next;
}

type Told = Pick<CampaignState, 'marks' | 'enough' | 'answers' | 'word' | 'ribbons' | 'memory'> &
  Partial<Pick<CampaignState, 'bonds' | 'returns'>>;

function matches(rule: MarkRule | undefined, state: Told): boolean {
  if (!rule) return true;
  if (typeof rule === 'string') return state.marks.includes(rule);
  const has = (mark: Mark) => state.marks.includes(mark);
  const { any, all, memory, none, enough, word, ribbons, active, maxActive, answered, echo, bond } =
    rule;
  const heard = echo === undefined || echoOf(state) >= echo;
  const close = !bond || bond.any.some((who) => (state.bonds?.[who] ?? 0) >= bond.atLeast);
  // uma qualidade com `any` é "uma coisa ou outra" (Dorn aceita pela ordem de Aldren ou pelo Bastante)
  const quality = enough !== undefined || word !== undefined || memory !== undefined;
  const reached =
    (enough !== undefined && (state.enough ?? 0) >= enough) ||
    (word !== undefined && (state.word ?? 0) >= word) ||
    (memory !== undefined && (state.memory ?? 0) >= memory);
  const some = any ? any.some(has) || reached : !quality || reached;
  const worn = Object.entries(state.ribbons ?? {});
  const tied =
    !ribbons || ribbons.every((r) => worn.some(([id, s]) => s === r.state && (!r.id || r.id === id)));
  const count = worn.filter(([, s]) => s === 'active').length;
  const enoughTied = count >= (active ?? 0) && count <= (maxActive ?? Infinity);
  const given = answered ? state.answers?.[answered.decision] : undefined;
  const replied = !answered || (typeof given === 'string' && answered.options.includes(given));
  return (
    heard && close && (all ?? []).every(has) && some && replied && tied && enoughTied && !none?.some(has)
  );
}

export function pickVariant(scene: FocusScene, state: Mark[] | Told): SceneVariant {
  const told = Array.isArray(state) ? { marks: state } : state;
  return scene.variants.find((v) => matches(v.when, told)) ?? scene.variants[0];
}

function decisionOf(state: CampaignState): Decision | null {
  const id = state.pendingDecision;
  return id ? (contentOf(state).decisions[id] ?? PLACE_DECISIONS[id] ?? null) : null;
}

/** A opção como ela vale para quem está jogando. */
function optionFor(state: CampaignState, option: DecisionOption): DecisionOption {
  const variant = option.variants?.find((v) => matches(v.when, state));
  return variant ? { ...option, ...variant.change } : option;
}

function herbsOf(state: CampaignState, option: DecisionOption): number {
  const other = option.herbsWith;
  return other && state.marks.includes(other.mark) ? other.herbs : (option.herbs ?? 0);
}

function targetOf(state: CampaignState, { help, target }: Check): number {
  return help && (state.bonds[help.bond] ?? 0) >= help.atLeast ? target - help.by : target;
}

/** Uma opção só aparece como possível se houver ervas e minério para pagá-la. */
export function canChoose(state: CampaignState, decision: Decision, optionId: string): boolean {
  const found = decision.options.find((o) => o.id === optionId);
  if (!found || !matches(found.when, state)) return false;
  const option = optionFor(state, found);
  return (
    state.herbs + herbsOf(state, option) >= 0 && (state.stock ?? 0) + Math.min(0, option.stock ?? 0) >= 0
  );
}

/** Rola o dado, se houver, e grava as ervas, a marca e os laços. */
function ribbonsAfter(state: CampaignState, deed: Partial<Deed>): Partial<CampaignState> {
  const { ribbon, keeps, loosens } = deed;
  if (!ribbon && !keeps && !loosens) return {};
  const ribbons = { ...state.ribbons };
  if (ribbon) ribbons[ribbon] = 'active';
  if (loosens && ribbons[loosens] === 'active') ribbons[loosens] = 'loose';
  // só se cumpre o que ainda está no pulso
  const done = (keeps ?? []).filter((id) => ribbons[id] === 'active');
  for (const id of done) ribbons[id] = 'kept';
  return { ribbons, word: Math.min(MAX_QUALITY, (state.word ?? 0) + done.length) };
}

function startSide(state: CampaignState, id: string): Partial<CampaignState> {
  return { side: { id, step: 0 }, seen: [...(state.seen ?? []), id] };
}

/** O que uma cena contada muda sozinha. */
function applyTold(state: CampaignState, deed: Pick<Deed, 'keeps' | 'bonds' | 'mark'>): CampaignState {
  return {
    ...state,
    marks: addMark(state.marks, deed.mark),
    bonds: addBonds(state.bonds, deed.bonds),
    ...ribbonsAfter(state, deed),
  };
}

/** Companheiros que um dado ruim não perde: pular a pausa e o Modo Gentil os poupam (AV39). */
const SPARED_MARKS: Mark[] = ['nara'];

function perform(state: CampaignState, deed: Deed, herbs: number, random: Random, spare = false) {
  const { check } = deed;
  const roll = check ? rollD20(random) : null;
  const success = !check || roll! >= targetOf(state, check);
  const fail = success ? undefined : check?.onFail;
  const spared = !success && spare && !!deed.mark && SPARED_MARKS.includes(deed.mark);
  const earned = deed.markNeedsSuccess && !success && !spared ? undefined : deed.mark;
  const marks = addMark(addMark(state.marks, earned), fail?.mark);
  return {
    state: {
      ...state,
      pendingDecision: null,
      lampLit: false,
      herbs: addHerbs(state, herbs + (fail?.herbs ?? 0)),
      marks: deed.removes && success ? marks.filter((m) => !deed.removes!.includes(m)) : marks,
      bonds: addBonds(state.bonds, deed.bonds, success ? check?.onPass?.bonds : undefined),
      ...(deed.stock ? { stock: addStock(state, deed.stock) } : {}),
      ...(deed.enough ? { enough: Math.min(MAX_QUALITY, (state.enough ?? 0) + deed.enough) } : {}),
      ...ribbonsAfter(state, deed),
      ...(deed.memory ? { memory: Math.min(MAX_QUALITY, (state.memory ?? 0) + deed.memory) } : {}),
      ...(deed.starts ? startSide(state, deed.starts) : {}),
    },
    text: spared ? deed.text : (fail?.text ?? deed.text),
    roll,
    success,
  };
}

/** `optionId` nulo é a pausa pulada: quem está junto decide, e nada é tirado. */
export function resolveDecision(
  state: CampaignState,
  optionId: string | null,
  random: Random,
  gentle = false,
): DecisionResult {
  const decision = decisionOf(state);
  if (!decision) throw new Error('Não há decisão pendente.');

  const id = state.pendingDecision!;
  const answered = (result: ReturnType<typeof perform>, option: string | null) =>
    // a Floresta não guarda respostas: nada nela volta a perguntar o que foi dito
    state.region && state.region !== 'forest'
      ? { ...result, state: { ...result.state, answers: { ...state.answers, [id]: option } } }
      : result;

  if (optionId === null) {
    const changed = decision.skipWhen?.find((s) => matches(s.when, state));
    const skip = { ...decision.skip, ...changed?.change };
    return {
      ...answered(perform(state, skip, 0, random, true), null),
      decider: skip.decider ?? null,
      remembers: null,
    };
  }
  const found = decision.options.find((o) => o.id === optionId);
  if (!found || !canChoose(state, decision, optionId)) {
    throw new Error(`Opção indisponível: ${optionId}`);
  }
  const option = optionFor(state, found);
  return {
    ...answered(perform(state, option, herbsOf(state, option), random, gentle), optionId),
    decider: null,
    remembers: option.remembers ?? null,
  };
}

function endingIn(content: RegionContent, state: Told): EndingId {
  return content.endingOrder.find((e) => e.needs.every((rule) => matches(rule, state)))!.id;
}

export function endingFor(version: StoryVersion, marks: Mark[]): EndingId {
  return endingIn(contentOf({ version }), { marks });
}

const extrasIn = (content: RegionContent, id: EndingId, state: Told) =>
  (content.endings[id]!.also ?? []).filter((extra) => matches(extra.when, state));

function tellIn(content: RegionContent, id: EndingId, state: Told): Ending {
  const { companions, title, relic, hook, lines } = content.endings[id]!;
  const extras = extrasIn(content, id, state).flatMap((extra) => extra.lines);
  return { id, companions, title, relic, ...(hook ? { hook } : {}), lines: [...lines, ...extras] };
}

/** O final contado com os trechos que as marcas abriram. */
export function tellEnding(version: StoryVersion, id: EndingId, marks: Mark[]): Ending {
  return tellIn(contentOf({ version }), id, { marks });
}

/** O final da região em que a campanha está. */
export function endingOfRegion(state: CampaignState, id: EndingId): Ending {
  return tellIn(contentOf(state), id, state);
}

/** O fim da região também mexe nos laços: quem foi poupado da verdade descobre. */
function closeRegion(state: CampaignState): { bonds: Bonds; marks: Mark[]; ending: Ending } {
  const content = contentOf(state);
  const id = endingIn(content, state);
  const found = extrasIn(content, id, state).map((extra) => extra.bonds);
  return {
    bonds: addBonds(state.bonds, content.endings[id]!.bonds, ...found),
    marks: addMark(state.marks, content.endings[id]!.mark),
    ending: tellIn(content, id, state),
  };
}

/** A cena do foco com tudo o que as marcas abrem nela; nos espaços de trilha, uma é sorteada. */
function stageScene(scene: FocusScene, state: CampaignState, random: Random) {
  const variant = pickVariant(scene, state);
  const open: Storylet[] = variant.fixed
    ? []
    : (scene.pool ?? []).filter((s) => matches(s.when, state) && !state.seen?.includes(s.id));
  // a cena padrão entra no sorteio em pé de igualdade com as alternativas
  const drawn = open.length ? open[Math.floor(random() * (open.length + 1)) - 1] : undefined;
  const own = (scene.also ?? []).filter((extra) => matches(extra.when, state));
  const theirs = (drawn?.also ?? []).filter((extra) => matches(extra.when, state));
  const glimpse = state.lampLit ? (scene.lit ?? []) : [];
  const told = drawn ? [...drawn.lines, ...theirs.flatMap((e) => e.lines)] : variant.lines;
  return {
    boss: variant.boss,
    deed: variant.deed,
    decision: variant.boss?.decision ?? variant.decision ?? scene.decision ?? null,
    herbs: variant.herbs ?? 0,
    extraHerbs: own.reduce((sum, extra) => sum + (extra.herbs ?? 0), 0),
    bonds: drawn ? drawn.bonds : scene.bonds,
    seen: drawn?.id,
    usedLamp: glimpse.length > 0,
    shown: {
      title: scene.title,
      lines: [...told, ...own.flatMap((extra) => extra.lines), ...glimpse],
      boss: !!scene.boss,
    },
  };
}

/** O saque do foco: erva, e o recurso da região quando há um. */
function lootFor(state: CampaignState, quest: QuestKind, random: Random) {
  const { tuning } = contentOf(state);
  const herbs = tuning.herbs ? tuning.herbs[quest] : herbsForFocus(quest, random);
  const range = tuning.stock?.[quest];
  const stock = range ? range[0] + Math.floor(random() * (range[1] - range[0] + 1)) : 0;
  return { herbs, stock };
}

/** O achado que começa depois do foco que acabou de ser visto, se a história o abriu. */
function sideAfter(state: CampaignState, lampWasLit: boolean): SideQuest | undefined {
  return contentOf(state).sides?.find(
    (s) =>
      s.after === state.focusDone &&
      !state.seen?.includes(s.id) &&
      matches(s.when, state) &&
      (!s.needsLamp || lampWasLit),
  );
}

/** Um foco dentro de um achado: rende o saque e conta a cena, sem andar na trilha da região. */
function sideFocus(state: CampaignState, quest: QuestKind, random: Random) {
  const side = contentOf(state).sides!.find((s) => s.id === state.side!.id)!;
  const step = side.steps[state.side!.step];
  const loot = lootFor(state, quest, random);
  const last = state.side!.step + 1 >= side.steps.length;
  const looted: CampaignState = {
    ...state,
    herbs: addHerbs(state, loot.herbs),
    ...(state.stock === undefined ? {} : { stock: addStock(state, loot.stock) }),
    pendingDecision: step.decision ?? null,
    side: last ? null : { id: side.id, step: state.side!.step + 1 },
  };
  const next = step.deed ? applyTold(looted, step.deed) : looted;
  const extra = (step.also ?? []).filter((e) => matches(e.when, state)).flatMap((e) => e.lines);
  return {
    state: next,
    camp: {
      focus: state.focusDone,
      herbsGained: next.herbs - state.herbs,
      bagFull: next.herbs - state.herbs < loot.herbs,
      stockGained: (next.stock ?? 0) - (state.stock ?? 0),
      scene: { title: step.title, lines: [...step.lines, ...extra], boss: false },
      decision: next.pendingDecision,
      bossOutcome: null,
      ending: null,
    } satisfies Camp,
  };
}

/** Um foco num lugar antigo: rende o saque e conta a cena, sem andar na trilha da região. */
function placeFocus(state: CampaignState, quest: QuestKind, random: Random) {
  const place = placeOf(state.outing!)!;
  const done = state.places?.[place.id] ?? 0;
  const step = place.steps[done];
  const loot = lootFor(state, quest, random);
  const next: CampaignState = {
    ...state,
    herbs: addHerbs(state, loot.herbs),
    ...(state.stock === undefined ? {} : { stock: addStock(state, loot.stock) }),
    pendingDecision: step.decision ?? null,
    places: { ...state.places, [place.id]: done + 1 },
    outing: done + 1 >= place.steps.length ? null : place.id,
  };
  const extra = (step.also ?? []).filter((e) => matches(e.when, state)).flatMap((e) => e.lines);
  return {
    state: next,
    camp: {
      focus: state.focusDone,
      herbsGained: next.herbs - state.herbs,
      bagFull: next.herbs - state.herbs < loot.herbs,
      stockGained: (next.stock ?? 0) - (state.stock ?? 0),
      scene: { title: place.title, lines: [...step.lines, ...extra], boss: false },
      decision: next.pendingDecision,
      bossOutcome: null,
      ending: null,
    } satisfies Camp,
  };
}

/** "O Retorno": quem volta de dias parado é reconhecido, nunca cobrado. */
const RETURN_LINES: DialogueLine[] = [
  {
    who: 'narrador',
    text: 'A névoa recuou quando você atravessou a porta. Aldren nunca voltou. Você voltou.',
  },
];

/** Um foco concluído; `away` é o primeiro depois de dois dias ou mais parado. */
export function completeFocus(
  previous: CampaignState,
  quest: QuestKind,
  random: Random,
  away = false,
): { state: CampaignState; camp: Camp } {
  if (!away) return advance(previous, quest, random);
  const returns = Math.min(MAX_RETURNS, (previous.returns ?? 0) + 1);
  const { state, camp } = advance({ ...previous, returns }, quest, random);
  const scene = camp.scene ?? { title: 'O Retorno', lines: [], boss: false };
  return { state, camp: { ...camp, scene: { ...scene, lines: [...RETURN_LINES, ...scene.lines] } } };
}

/**
 * Um foco concluído: rende o saque e abre o acampamento. Decisão que ficou sem resposta conta como pulada, para nada
 * se acumular. Depois do último foco da região, só o saque continua.
 */
function advance(
  previous: CampaignState,
  quest: QuestKind,
  random: Random,
): { state: CampaignState; camp: Camp } {
  const base = previous.pendingDecision ? resolveDecision(previous, null, random).state : previous;
  if (base.outing) return placeFocus(base, quest, random);
  if (base.side) return sideFocus(base, quest, random);
  const { scenes, tuning, visit } = contentOf(base);
  const focus = base.focusDone + 1;
  const scene = scenes.find((s) => s.focus === focus);
  const staged = scene ? stageScene(scene, base, random) : null;
  const visiting =
    visit && focus >= tuning.length + visit.after && matches(visit.when, base) ? visit : null;

  const rolled = lootFor(base, quest, random);
  const loot = Math.max(0, rolled.herbs + (staged?.herbs ?? 0));
  const found = loot + (staged?.extraHerbs ?? 0);
  const seen = staged?.seen ? [...(base.seen ?? []), staged.seen] : base.seen;
  let state: CampaignState = {
    ...base,
    focusDone: focus,
    herbs: addHerbs(base, found),
    ...(tuning.stock ? { stock: addStock(base, rolled.stock) } : {}),
    marks: addMark(addMark(base.marks, staged?.boss?.mark), visiting?.mark),
    bonds: staged?.bonds ? addBonds(base.bonds, staged.bonds) : base.bonds,
    pendingDecision: staged?.decision ?? null,
    lampLit: staged?.usedLamp ? false : base.lampLit,
    ...(seen ? { seen } : {}),
  };
  if (staged?.deed) state = applyTold(state, staged.deed);
  const side = sideAfter(state, base.lampLit);
  if (side) {
    const lampLit = side.needsLamp ? false : state.lampLit;
    state = {
      ...state,
      lampLit,
      side: { id: side.id, step: 0 },
      seen: [...(state.seen ?? []), side.id],
    };
  }
  const closing = focus === tuning.length ? closeRegion(state) : null;

  return {
    state: closing ? { ...state, bonds: closing.bonds, marks: closing.marks } : state,
    camp: {
      focus,
      herbsGained: state.herbs - base.herbs,
      bagFull: state.herbs - base.herbs < found,
      ...(tuning.stock ? { stockGained: (state.stock ?? 0) - (base.stock ?? 0) } : {}),
      scene: visiting
        ? { title: visiting.title, lines: visiting.lines, boss: false }
        : (staged?.shown ?? null),
      decision: state.pendingDecision,
      bossOutcome: staged?.boss?.outcome ?? null,
      ending: closing?.ending ?? null,
    },
  };
}

export function brewPotion(state: CampaignState): CampaignState {
  const { potionCost } = contentOf(state).tuning;
  if (state.herbs < potionCost) throw new Error('Ervas insuficientes.');
  return { ...state, herbs: state.herbs - potionCost, potions: state.potions + 1 };
}

/** A lamparina acesa mostra o risco da próxima escolha; apaga quando a escolha é feita. */
export function lightLamp(state: CampaignState): CampaignState {
  if (state.lampLit) return state;
  const { lampCost } = contentOf(state).tuning;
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
    weighty: !!decision.weighty,
    omen: (state.lampLit ? decision.omen?.lit : decision.omen?.dark) ?? null,
    options: decision.options
      .filter((o) => matches(o.when, state))
      .map((found) => {
        const o = optionFor(state, found);
        return {
          id: o.id,
          label: o.label,
          herbs: herbsOf(state, o),
          ...(o.stock ? { stock: o.stock } : {}),
          risky: state.lampLit ? !!o.check : null,
          target: state.lampLit && o.check ? targetOf(state, o.check) : null,
          available: canChoose(state, decision, o.id),
        };
      }),
  };
}

const SPEAKER_NAMES: Partial<Record<DialogueLine['who'], string>> = {
  nara: 'Nara',
  bram: 'Bram',
  gloin: 'Gloin',
  dorn: 'Dorn',
  korga: 'Korga',
  pip: 'Pip',
  morga: 'Morga',
  arquivista: 'O arquivista',
  ivo: 'Ivo',
  aldren: 'Aldren',
  lio: 'Lio',
};

/** O epílogo em texto corrido, para a crônica: a narração como está e as falas com o nome de quem falou. */
export function endingStory(ending: Ending, chain: string[] = []): string {
  const told = ending.lines.map((l) => {
    const name = SPEAKER_NAMES[l.who];
    return name ? `${name}: "${l.text}"` : l.text;
  });
  const path = chain.length ? [`O que o caminho deixou: ${chain.join(' ')}`] : [];
  return [...told, ...(ending.hook ? [ending.hook] : []), ...path].join(' ');
}

/** A lamparina faz diferença no próximo foco: a cena tem um vislumbre ou abre um achado. */
export function lampMatters(state: CampaignState): boolean {
  const { scenes, sides } = contentOf(state);
  const next = state.focusDone + 1;
  return (
    !!scenes.find((s) => s.focus === next)?.lit || !!sides?.some((s) => s.needsLamp && s.after === next)
  );
}

/** Os lugares do mapa, um por foco: o nome só aparece onde a névoa já se dissipou. */
export function mapStops(state: CampaignState) {
  return contentOf(state).scenes.map((scene) => ({
    focus: scene.focus,
    title: scene.focus <= state.focusDone ? scene.title : null,
  }));
}

/** Parte do mapa sem névoa, de 0 a 1; o que foi revelado não volta a se cobrir. */
export function revealedShare(state: CampaignState): number {
  return Math.min(1, state.focusDone / contentOf(state).tuning.length);
}
