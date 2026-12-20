import type { CampaignState, Ending, Random } from '../../../src/adventure/adventure.types';
import { FOREST_V1 } from '../../../src/adventure/content/forest-v1.content';
import {
  brewPotion,
  completeFocus,
  endingFor,
  lightLamp,
  newCampaign,
  resolveDecision,
  mapStops,
  revealedShare,
  viewDecision,
} from '../../../src/adventure/rules/campaign.util';
import { rollD20 } from '../../../src/adventure/rules/dice.util';

const low: Random = () => 0; // dado 1, saque menor
const high: Random = () => 0.99; // dado 20, saque maior

/** Joga a região inteira; `choose` responde a cada decisão (nulo = pausa pulada). */
function play(choose: (decision: string) => string | null, random: Random) {
  let state: CampaignState = newCampaign(1);
  let ending: Ending | null = null;
  for (let focus = 1; focus <= FOREST_V1.tuning.length; focus += 1) {
    const step = completeFocus(state, 'gather', random);
    state = step.state;
    ending = step.camp.ending ?? ending;
    if (state.pendingDecision) {
      state = resolveDecision(state, choose(state.pendingDecision), random).state;
    }
  }
  return { state, ending };
}

const said = (step: ReturnType<typeof completeFocus>) =>
  step.camp.scene?.lines.map((line) => line.text).join(' ');

describe('Aventura: a floresta da versão 1, para quem já tinha começado', () => {
  it('o dado vai de 1 a 20', () => {
    expect(rollD20(low)).toBe(1);
    expect(rollD20(high)).toBe(20);
  });

  it('tem um roteiro de 8 focos com as três decisões', () => {
    expect(FOREST_V1.scenes.map((s) => s.focus)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(FOREST_V1.scenes.map((s) => s.decision).filter(Boolean)).toEqual(
      Object.keys(FOREST_V1.decisions),
    );
  });

  it('a coleta rende mais ervas que a caça', () => {
    const state = newCampaign(1);
    expect(completeFocus(state, 'gather', low).camp.herbsGained).toBe(2);
    expect(completeFocus(state, 'hunt', low).camp.herbsGained).toBe(0);
    expect(completeFocus(state, 'hunt', high).camp.herbsGained).toBe(1);
  });

  it('ajudar e procurar Nara com luz termina com as duas cadeiras ocupadas', () => {
    const choices: Record<string, string> = { scout: 'help', trap: 'free', voice: 'light' };
    const { state, ending } = play((d) => choices[d], high);

    expect(state.marks).toEqual(['atalho', 'clemencia', 'nara']);
    expect(ending?.companions).toEqual(['nara', 'bram']);
  });

  it('ir direto ao sino deixa a cadeira de Nara vazia', () => {
    const choices: Record<string, string> = { scout: 'keep', trap: 'leave', voice: 'bell' };
    const { state, ending } = play((d) => choices[d], low);

    expect(state.marks).toEqual(['pressa', 'frieza', 'sino']);
    expect(ending?.companions).toEqual(['bram']);
  });

  it('a escolha muda a cena seguinte', () => {
    const atFocus2 = completeFocus(completeFocus(newCampaign(1), 'gather', low).state, 'gather', low);
    const helped = resolveDecision(atFocus2.state, 'help', low).state;
    const kept = resolveDecision(atFocus2.state, 'keep', low).state;

    expect(said(completeFocus(helped, 'gather', low))).toContain('vala seca');
    expect(said(completeFocus(kept, 'gather', low))).toContain('flecha');
    expect(completeFocus(kept, 'gather', low).camp.herbsGained).toBe(1);
  });

  it('pular nunca tira ervas nem conta como escolha', () => {
    const state: CampaignState = { ...newCampaign(1), pendingDecision: 'trap' };
    const result = resolveDecision(state, null, low);

    expect(result.state.herbs).toBe(state.herbs);
    expect(result.state.marks).toEqual([]);
    expect(result.state.pendingDecision).toBeNull();
  });

  it('decisão sem resposta vira pulada no foco seguinte, sem acumular', () => {
    const state: CampaignState = { ...newCampaign(1), focusDone: 2, pendingDecision: 'scout' };
    const step = completeFocus(state, 'gather', low);

    expect(step.state.focusDone).toBe(3);
    expect(step.state.pendingDecision).toBeNull();
    expect(step.state.marks).toEqual([]);
  });

  it('dado ruim ao soltar o goblin custa uma erva; no escuro, não encontra Nara', () => {
    const trap: CampaignState = { ...newCampaign(1), pendingDecision: 'trap' };
    const freed = resolveDecision(trap, 'free', low);
    expect(freed).toMatchObject({ roll: 1, success: false });
    expect(freed.state.herbs).toBe(trap.herbs - 1);

    const voice: CampaignState = { ...newCampaign(1), pendingDecision: 'voice' };
    expect(resolveDecision(voice, 'dark', low).state.marks).toEqual([]);
    expect(resolveDecision(voice, 'dark', high).state.marks).toEqual(['nara']);
  });

  it('não deixa gastar ervas que não existem', () => {
    const state: CampaignState = { ...newCampaign(1), herbs: 0, pendingDecision: 'voice' };

    expect(viewDecision(state)?.options.map((o) => o.available)).toEqual([false, true, true]);
    expect(() => resolveDecision(state, 'light', low)).toThrow('indisponível');
    expect(() => brewPotion(state)).toThrow('insuficientes');
  });

  it('a lamparina mostra o risco só enquanto a escolha está aberta', () => {
    const state: CampaignState = { ...newCampaign(1), herbs: 3, pendingDecision: 'trap' };
    expect(viewDecision(state)?.options[0]).toMatchObject({ risky: null, target: null });

    const lit = lightLamp(state);
    expect(lit.herbs).toBe(0);
    expect(viewDecision(lit)?.options[0]).toMatchObject({ risky: true, target: 8 });
    expect(resolveDecision(lit, 'leave', low).state.lampLit).toBe(false);
  });

  it('a poção gasta três ervas', () => {
    const state = brewPotion({ ...newCampaign(1), herbs: 4 });
    expect(state).toMatchObject({ herbs: 1, potions: 1 });
  });

  it('o mapa se abre com os focos e não passa do fim', () => {
    expect(revealedShare(newCampaign(1))).toBe(0);
    expect(revealedShare({ ...newCampaign(1), focusDone: 4 })).toBe(0.5);
    expect(revealedShare({ ...newCampaign(1), focusDone: 30 })).toBe(1);
  });

  it('o mapa só dá nome aos lugares que o foco já revelou', () => {
    const stops = mapStops({ ...newCampaign(1), focusDone: 2 });

    expect(stops).toHaveLength(8);
    expect(stops.map((s) => s.title).slice(0, 3)).toEqual([
      'A porta do Saguão',
      'O batedor ferido',
      null,
    ]);
  });

  it('o segundo final vale para qualquer outro caminho', () => {
    expect(endingFor(1, ['nara'])).toBe('empty-chair');
    expect(endingFor(1, ['nara', 'atalho'])).toBe('two-chairs');
  });
});
