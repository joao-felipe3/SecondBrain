import type {
  CampaignState,
  Decision,
  DecisionId,
  DialogueLine,
  Ending,
  FocusScene,
  Mark,
  QuestKind,
  Random,
  SceneVariant,
} from '../adventure.types';
import {
  FOREST_DECISIONS,
  FOREST_ENDINGS,
  FOREST_SCENES,
  FOREST_TUNING,
} from '../content/forest.content';
import { rollD20 } from './dice.util';
import { herbsForFocus } from './loot.util';

export interface DecisionResult {
  state: CampaignState;
  text: string;
  /** número tirado no d20, quando houve risco */
  roll: number | null;
  success: boolean;
}

export interface Camp {
  focus: number;
  herbsGained: number;
  scene: { title: string; lines: DialogueLine[]; boss: boolean } | null;
  decision: DecisionId | null;
  ending: Ending | null;
}

export function newCampaign(): CampaignState {
  return {
    focusDone: 0,
    herbs: FOREST_TUNING.startingHerbs,
    potions: 0,
    marks: [],
    pendingDecision: null,
    lampLit: false,
  };
}

const addHerbs = (state: CampaignState, delta: number) => Math.max(0, state.herbs + delta);

const addMark = (marks: Mark[], mark?: Mark): Mark[] =>
  mark && !marks.includes(mark) ? [...marks, mark] : marks;

export function pickVariant(scene: FocusScene, marks: Mark[]): SceneVariant {
  return scene.variants.find((v) => !v.when || marks.includes(v.when)) ?? scene.variants[0];
}

/** Uma opção só aparece como possível se houver ervas para pagá-la. */
export function canChoose(state: CampaignState, decision: Decision, optionId: string): boolean {
  const option = decision.options.find((o) => o.id === optionId);
  return !!option && state.herbs + (option.herbs ?? 0) >= 0;
}

/** `optionId` nulo é a pausa pulada: segue o caminho seguro e nada é tirado. */
export function resolveDecision(
  state: CampaignState,
  optionId: string | null,
  random: Random,
): DecisionResult {
  if (!state.pendingDecision) throw new Error('Não há decisão pendente.');
  const decision = FOREST_DECISIONS[state.pendingDecision];
  const done = { ...state, pendingDecision: null, lampLit: false };

  if (optionId === null) {
    const { check, mark, text } = decision.skip;
    const roll = check ? rollD20(random) : null;
    const success = !check || roll! >= check.target;
    return {
      state: { ...done, marks: success ? addMark(state.marks, mark) : state.marks },
      text,
      roll,
      success,
    };
  }

  const option = decision.options.find((o) => o.id === optionId);
  if (!option || !canChoose(state, decision, optionId)) {
    throw new Error(`Opção indisponível: ${optionId}`);
  }
  const roll = option.check ? rollD20(random) : null;
  const success = !option.check || roll! >= option.check.target;
  const fail = success ? undefined : option.check?.onFail;
  const herbs = addHerbs(state, (option.herbs ?? 0) + (fail?.herbs ?? 0));
  const marks = option.markNeedsSuccess && !success ? state.marks : addMark(state.marks, option.mark);

  return { state: { ...done, herbs, marks }, text: fail?.text ?? option.text, roll, success };
}

export function endingFor(marks: Mark[]): Ending {
  const together = marks.includes('nara') && (marks.includes('clemencia') || marks.includes('atalho'));
  return FOREST_ENDINGS[together ? 'two-chairs' : 'empty-chair'];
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
  const focus = base.focusDone + 1;
  const scene = FOREST_SCENES.find((s) => s.focus === focus) ?? null;
  const variant = scene ? pickVariant(scene, base.marks) : null;

  // o sino, já procurado antes, rende mais no chefe
  const bellBonus = scene?.boss && base.marks.includes('sino') ? 2 : 0;
  const loot = Math.max(0, herbsForFocus(quest, random) + (variant?.herbs ?? 0)) + bellBonus;
  const decision = scene?.decision ?? null;

  return {
    state: { ...base, focusDone: focus, herbs: base.herbs + loot, pendingDecision: decision },
    camp: {
      focus,
      herbsGained: loot,
      scene: scene ? { title: scene.title, lines: variant!.lines, boss: !!scene.boss } : null,
      decision,
      ending: focus === FOREST_TUNING.length ? endingFor(base.marks) : null,
    },
  };
}

export function brewPotion(state: CampaignState): CampaignState {
  if (state.herbs < FOREST_TUNING.potionCost) throw new Error('Ervas insuficientes.');
  return { ...state, herbs: state.herbs - FOREST_TUNING.potionCost, potions: state.potions + 1 };
}

/** A lamparina acesa mostra o risco da próxima escolha; apaga quando a escolha é feita. */
export function lightLamp(state: CampaignState): CampaignState {
  if (state.lampLit) return state;
  if (state.herbs < FOREST_TUNING.lampCost) throw new Error('Ervas insuficientes.');
  return { ...state, herbs: state.herbs - FOREST_TUNING.lampCost, lampLit: true };
}

/** O que a tela recebe da decisão pendente: a dificuldade do dado só aparece com a lamparina. */
export function viewDecision(state: CampaignState) {
  if (!state.pendingDecision) return null;
  const decision = FOREST_DECISIONS[state.pendingDecision];
  return {
    id: decision.id,
    options: decision.options.map((o) => ({
      id: o.id,
      label: o.label,
      herbs: o.herbs ?? 0,
      risky: state.lampLit ? !!o.check : null,
      target: state.lampLit ? (o.check?.target ?? null) : null,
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
  return FOREST_SCENES.map((scene) => ({
    focus: scene.focus,
    title: scene.focus <= state.focusDone ? scene.title : null,
  }));
}

/** Parte do mapa sem névoa, de 0 a 1; o que foi revelado não volta a se cobrir. */
export function revealedShare(state: CampaignState): number {
  return Math.min(1, state.focusDone / FOREST_TUNING.length);
}
