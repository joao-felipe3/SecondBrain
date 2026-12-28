import type { CampaignState, Mark, Random } from '../../../src/adventure/adventure.types';
import { MINES } from '../../../src/adventure/content/mines.content';
import { RUINS } from '../../../src/adventure/content/ruins.content';
import { SWAMP } from '../../../src/adventure/content/swamp.content';
import {
  completeFocus,
  enterRegion,
  lightLamp,
  newCampaign,
  resolveDecision,
  viewDecision,
} from '../../../src/adventure/rules/campaign.util';

const HIGH: Random = () => 0.99;
const LOW: Random = () => 0;

const arrive = (marks: Mark[] = [], extra: Partial<CampaignState> = {}): CampaignState => ({
  ...enterRegion({ ...newCampaign(), marks, herbs: 6 }, 'swamp'),
  ...extra,
});

function play(
  start: CampaignState,
  choose: (decision: string, options: string[]) => string | null,
  random: Random,
  { lamp = false } = {},
) {
  let state = start;
  const titles: string[] = [];
  let ending: string | null = null;
  for (let i = 0; i < 60 && !ending; i++) {
    if (lamp) state = lightLamp({ ...state, herbs: 6 });
    const done = completeFocus(state, i % 2 ? 'hunt' : 'gather', random);
    state = done.state;
    titles.push(done.camp.scene!.title);
    ending = done.camp.ending?.id ?? null;
    if (state.pendingDecision) {
      const open = viewDecision(state)!.options.filter((o) => o.available);
      state = resolveDecision(
        state,
        choose(
          state.pendingDecision,
          open.map((o) => o.id),
        ),
        random,
      ).state;
    }
  }
  return { state, titles, ending };
}

const sentences = (text: string) =>
  text.split(/[.!?…]+(?=\s+["“]?[A-ZÀ-Ú]|["”]?\.?$)/).filter((part) => part && part !== '.').length;

describe.each([
  ['Minas', MINES],
  ['Pântano', SWAMP],
  ['Ruínas', RUINS],
])('%s: o texto', (_, region) => {
  it('tem os focos em ordem e falas de no máximo 2 frases', () => {
    expect(region.scenes.map((s) => s.focus)).toEqual(
      Array.from({ length: region.tuning.length }, (_, i) => i + 1),
    );
    const lines = [
      ...region.scenes.flatMap((s) => [
        ...s.variants.flatMap((v) => v.lines),
        ...(s.also ?? []).flatMap((e) => e.lines),
        ...(s.pool ?? []).flatMap((p) => p.lines),
        ...(s.lit ?? []),
      ]),
      ...(region.sides ?? []).flatMap((s) => s.steps.flatMap((step) => step.lines)),
    ];
    expect(lines.filter((l) => sentences(l.text) > 2).map((l) => l.text)).toEqual([]);
  });

  it('toda decisão citada existe', () => {
    const cited = [
      ...region.scenes.flatMap((s) => [
        s.decision,
        ...s.variants.flatMap((v) => [v.decision, v.boss?.decision]),
      ]),
      ...(region.sides ?? []).flatMap((s) => s.steps.map((step) => step.decision)),
    ].filter(Boolean);
    for (const id of cited) expect(region.decisions[id!]).toBeDefined();
  });
});

describe('Pântano: fitas e Palavra', () => {
  const at = (focusDone: number, extra: Partial<CampaignState> = {}) =>
    arrive(extra.marks ?? [], { focusDone, ...extra });

  it('prometer ao sapo põe a fita no pulso; soltar não custa nada', () => {
    const promised = resolveDecision(at(3, { pendingDecision: 'toll' }), 'big', HIGH).state;
    expect(promised.ribbons).toEqual({ sapo: 'active' });
    expect(promised.stock).toBe(3);

    const asked = completeFocus({ ...promised, focusDone: 6 }, 'hunt', LOW).state;
    expect(asked.pendingDecision).toBe('collect-big');
    const loose = resolveDecision(asked, 'loose', HIGH).state;
    expect(loose.ribbons).toEqual({ sapo: 'loose' });
    expect(loose.word).toBe(0);
    expect(loose.marks).toContain('fita-sapo');
  });

  it('cumprir a fita grande são dois focos, e a Palavra sobe no fim deles', () => {
    const asked = at(7, {
      pendingDecision: 'collect-big',
      ribbons: { sapo: 'active' },
      marks: ['fita-sapo'],
    });
    let state = resolveDecision(asked, 'keep', HIGH).state;
    for (const word of [0, 1]) {
      state = completeFocus(state, 'gather', HIGH).state;
      expect(state.word).toBe(word);
      expect(state.focusDone).toBe(7);
    }
    expect(state.ribbons).toEqual({ sapo: 'kept' });
    expect(completeFocus(state, 'gather', HIGH).state.focusDone).toBe(8);
  });

  it('o foco 20 cumpre sozinho as fitas que ainda estão no pulso', () => {
    const { state } = completeFocus(
      at(19, { ribbons: { chama: 'active', nara: 'active' } }),
      'gather',
      HIGH,
    );
    expect(state.ribbons).toEqual({ chama: 'kept', nara: 'kept' });
    expect(state.word).toBe(2);
  });

  it('desviar só aparece para quem tem Tomé', () => {
    const options = (marks: Mark[]) =>
      viewDecision(at(8, { marks, pendingDecision: 'ambush' }))!.options.map((o) => o.id);
    expect(options([])).toEqual(['talk', 'surprise']);
    expect(options(['tome'])).toEqual(['talk', 'surprise', 'detour']);
  });

  it('Morga cede por Palavra ou pela promessa de Korga', () => {
    const boss = (extra: Partial<CampaignState>) =>
      completeFocus(at(26, extra), 'hunt', HIGH).camp.bossOutcome;
    expect(boss({ word: 3 })).toBe('yielded');
    expect(boss({ marks: ['promessa'] })).toBe('yielded');
    expect(boss({ word: 2 })).toBe('defeated');
  });

  it('as escolhas grandes de Morga trazem indício antes da decisão (AV26)', () => {
    expect(viewDecision(at(27, { pendingDecision: 'ribbons' }))!.omen).toContain('Pip');
    expect(viewDecision(at(27, { pendingDecision: 'ribbons', lampLit: true }))!.omen).toContain(
      'página em branco',
    );
    expect(viewDecision(at(24, { pendingDecision: 'korga-ribbon', lampLit: true }))!.omen).toContain(
      'Korga',
    );
  });
});

describe('Pântano: caminhos', () => {
  it('quem pula tudo chega ao fim, com Nara resgatada', () => {
    const run = play(arrive(), () => null, LOW);
    expect(run.ending).toBe('ribbon');
    expect(run.state.marks).toContain('nara-resgatada');
    expect(run.titles).toHaveLength(SWAMP.tuning.length);
  });

  it('a Fita de Lio só aparece para quem acende a lamparina entre as fitas', () => {
    expect(play(arrive(), () => null, HIGH).titles).not.toContain('A Fita de Lio');
    const lit = play(arrive(), () => null, HIGH, { lamp: true });
    expect(lit.titles.filter((t) => t === 'A Fita de Lio')).toHaveLength(3);
  });

  it.each(Array.from({ length: 60 }, (_, seed) => seed))(
    'caminho sorteado %i fecha a região',
    (seed) => {
      let s = seed + 1;
      const random: Random = () => (s = (s * 48271) % 2147483647) / 2147483647;
      const marks: Mark[] = seed % 2 ? ['nara', 'fiapo'] : seed % 3 ? ['tome'] : [];
      const run = play(
        arrive(marks),
        (_, options) => options[Math.floor(random() * (options.length + 1))] ?? null,
        random,
        { lamp: seed % 4 === 0 },
      );
      expect(run.ending).toBe('ribbon');
      expect(run.state.word).toBeLessThanOrEqual(4);
    },
  );
});
