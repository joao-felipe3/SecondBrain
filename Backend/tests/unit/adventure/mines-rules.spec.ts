import type { CampaignState, Mark, Random, Speaker } from '../../../src/adventure/adventure.types';
import { MINES } from '../../../src/adventure/content/mines.content';
import {
  canChoose,
  completeFocus,
  enterRegion,
  lightLamp,
  newCampaign,
  resolveDecision,
  viewDecision,
} from '../../../src/adventure/rules/campaign.util';

const HIGH: Random = () => 0.99;
const LOW: Random = () => 0;

/** quem acabou a Floresta com as marcas pedidas e acabou de chegar */
const arrive = (marks: Mark[] = [], extra: Partial<CampaignState> = {}): CampaignState => ({
  ...enterRegion({ ...newCampaign(), marks, herbs: 6 }, 'mines'),
  ...extra,
});

/** Joga a região inteira; `choose` diz a opção de cada decisão (nulo pula). */
function play(
  start: CampaignState,
  choose: (decision: string, options: string[]) => string | null,
  random: Random,
  { lamp = false } = {},
) {
  let state = start;
  const titles: string[] = [];
  const decided: string[] = [];
  let ending: string[] | null = null;
  for (let i = 0; i < 40 && !ending; i++) {
    if (lamp) state = lightLamp({ ...state, herbs: 6 });
    const done = completeFocus(state, i % 2 ? 'hunt' : 'gather', random);
    state = done.state;
    titles.push(done.camp.scene!.title);
    ending = done.camp.ending?.lines.map((l) => l.text) ?? null;
    if (state.pendingDecision) {
      const id = state.pendingDecision;
      const open = viewDecision(state)!.options.filter((o) => o.available);
      decided.push(id);
      const pick = choose(
        id,
        open.map((o) => o.id),
      );
      state = resolveDecision(state, pick, random).state;
    }
  }
  return { state, titles, decided, ending };
}

const skipAll = () => null;

describe('Minas: o roteiro', () => {
  it('tem os focos em ordem, até o último', () => {
    expect(MINES.scenes.map((s) => s.focus)).toEqual(
      Array.from({ length: MINES.tuning.length }, (_, i) => i + 1),
    );
  });

  it('cada fala tem no máximo 2 frases, e quem fala é conhecido', () => {
    const lines = [
      ...MINES.scenes.flatMap((s) => [
        ...s.variants.flatMap((v) => v.lines),
        ...(s.also ?? []).flatMap((e) => e.lines),
        ...(s.pool ?? []).flatMap((p) => [...p.lines, ...(p.also ?? []).flatMap((e) => e.lines)]),
        ...(s.lit ?? []),
      ]),
      ...(MINES.sides ?? []).flatMap((s) => s.steps.flatMap((step) => step.lines)),
    ];
    const speakers: Speaker[] = [
      'narrador',
      'agda',
      'bram',
      'nara',
      'goblin',
      'grolm',
      'gloin',
      'dorn',
      'mineira',
      'mineiro',
      'kobold',
      'voz',
    ];
    for (const line of lines) {
      expect(speakers).toContain(line.who);
      expect(
        line.text.split(/[.!?…]+(?=\s+["“]?[A-ZÀ-Ú]|["”]?$)/).filter(Boolean).length,
      ).toBeLessThanOrEqual(2);
    }
  });

  it('a bolsa de minério leva 8 e a coleta rende minério em vez de erva', () => {
    const start = arrive([], { stock: 7, herbs: 1 });
    const { state, camp } = completeFocus(start, 'gather', HIGH);
    expect(state.stock).toBe(8);
    expect(camp.stockGained).toBe(1);
    expect(state.herbs).toBe(1);
  });
});

describe('Minas: decisões', () => {
  const at = (pendingDecision: CampaignState['pendingDecision'], extra: Partial<CampaignState> = {}) =>
    arrive(extra.marks ?? [], { pendingDecision, ...extra });

  it('sem minério, refazer fica indisponível e dizer que está bom continua de pé', () => {
    const state = at('support', { stock: 1 });
    expect(canChoose(state, MINES.decisions.support!, 'redo')).toBe(false);
    const done = resolveDecision(state, 'ready', HIGH);
    expect(done.state.marks).toContain('mineira-livre');
    expect(done.state.enough).toBe(1);
  });

  it('com Fiapo, o caminho do goblin não tem dado e rende 2 minérios', () => {
    const done = resolveDecision(at('paths', { marks: ['fiapo'] }), 'goblin', LOW);
    expect(done.roll).toBeNull();
    expect(done.state.stock).toBe(2);
    expect(resolveDecision(at('paths'), 'goblin', LOW).roll).toBe(1);
  });

  it('tomar o badalo à força e falhar guarda a segunda chance', () => {
    const state = at('clapper', { marks: ['badalo-levado'] });
    const failed = resolveDecision(state, 'force', LOW).state;
    expect(failed.marks).toEqual(['badalo-levado', 'badalo-pendente']);
    const got = resolveDecision(state, 'force', HIGH).state;
    expect(got.marks).toEqual(['badalo-devolvido']);
  });

  it('quem vai com Nara ouve Nara decidir', () => {
    expect(resolveDecision(at('paths'), null, LOW).decider).toBe('brasa');
    expect(resolveDecision(at('paths', { marks: ['nara'] }), null, LOW).decider).toBe('nara');
  });
});

describe('Minas: chefe, achados e fim', () => {
  const boss = (extra: Partial<CampaignState>) =>
    completeFocus(arrive(extra.marks ?? [], { focusDone: 19, ...extra }), 'hunt', HIGH).camp.bossOutcome;

  it('Dorn esquece, aceita ou é derrotado conforme o que você fez', () => {
    expect(boss({ marks: ['livro-queimado'] })).toBe('forgot');
    expect(boss({ marks: ['ordem-de-aldren'] })).toBe('accepted');
    expect(boss({ enough: 3 })).toBe('accepted');
    expect(boss({ enough: 2 })).toBe('defeated');
  });

  it('a Pedra Sem Fim são dois focos a mais, que não andam na trilha', () => {
    const run = play(arrive(), (id, options) => (id === 'rumor' ? 'follow' : options[0]), HIGH);
    expect(run.titles.filter((t) => t === 'A Pedra Sem Fim')).toHaveLength(2);
    expect(run.titles.filter((t) => t !== 'A Pedra Sem Fim' && t !== 'O Molde Partido')).toHaveLength(
      22,
    );
  });

  it('o Molde Partido só aparece para quem acende a lamparina na forja', () => {
    expect(play(arrive(), skipAll, HIGH).titles).not.toContain('O Molde Partido');
    const lit = play(arrive(), skipAll, HIGH, { lamp: true });
    expect(lit.titles.filter((t) => t === 'O Molde Partido')).toHaveLength(3);
  });

  it('quem pula tudo chega ao fim da região, sem gastar minério nem erva', () => {
    const run = play(arrive(), skipAll, LOW);
    expect(run.ending).not.toBeNull();
    expect(run.state.focusDone).toBe(22);
    expect(run.state.marks).toContain('ordem-de-aldren');
  });

  it.each(Array.from({ length: 40 }, (_, seed) => seed))(
    'caminho sorteado %i fecha a região',
    (seed) => {
      let s = seed + 1;
      const random: Random = () => (s = (s * 48271) % 2147483647) / 2147483647;
      const marks: Mark[] = seed % 2 ? ['nara', 'fiapo', 'badalo-levado'] : ['grolm-livre'];
      const run = play(
        arrive(marks),
        (_, options) => options[Math.floor(random() * (options.length + 1))] ?? null,
        random,
        {
          lamp: seed % 3 === 0,
        },
      );
      expect(run.ending).not.toBeNull();
      expect(new Set(run.state.seen).size).toBe(run.state.seen!.length);
    },
  );
});
