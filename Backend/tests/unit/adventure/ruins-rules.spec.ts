import type { CampaignState, Mark, Random } from '../../../src/adventure/adventure.types';
import {
  completeFocus,
  enterRegion,
  lightLamp,
  newCampaign,
  resolveDecision,
  viewDecision,
} from '../../../src/adventure/rules/campaign.util';

const HIGH: Random = () => 0.99;

const arrive = (marks: Mark[] = [], extra: Partial<CampaignState> = {}): CampaignState => ({
  ...enterRegion({ ...newCampaign(), marks, herbs: 6 }, 'ruins'),
  ...extra,
});

function play(
  start: CampaignState,
  choose: (options: string[]) => string | null,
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
      state = resolveDecision(state, choose(open.map((o) => o.id)), random).state;
    }
  }
  return { state, titles, ending };
}

describe('Ruínas', () => {
  const boss = (extra: Partial<CampaignState>) =>
    completeFocus(arrive(extra.marks ?? [], { focusDone: 30, ...extra }), 'hunt', HIGH).camp.bossOutcome;

  it('o Escriba lembra, cede ou é vencido conforme o que ficou na crônica', () => {
    expect(boss({ marks: ['pagina', 'fita-de-lio'] })).toBe('remembered');
    expect(boss({ marks: ['pagina'], memory: 3 })).toBe('yielded');
    expect(boss({ marks: ['fita-de-lio'], memory: 2 })).toBe('defeated');
  });

  it('restaurar custa 3 páginas e sobe a Lembrança', () => {
    const at = arrive([], { pendingDecision: 'restore', stock: 3 });
    const done = resolveDecision(at, 'mines', HIGH).state;
    expect(done.stock).toBe(0);
    expect(done.memory).toBe(1);
    expect(viewDecision({ ...at, stock: 2 })!.options.every((o) => !o.available)).toBe(true);
  });

  it('a estátua não pede lamparina a quem traz a fita de Lio', () => {
    expect(play(arrive(['fita-de-lio']), () => null, HIGH).titles).toContain('A Estátua com Rosto');
    expect(play(arrive(), () => null, HIGH).titles).not.toContain('A Estátua com Rosto');
    const lit = play(arrive(), () => null, HIGH, { lamp: true });
    expect(lit.titles.filter((t) => t === 'A Estátua com Rosto')).toHaveLength(3);
    expect(lit.titles.filter((t) => t === 'A Partitura do Coro')).toHaveLength(3);
  });

  it.each(Array.from({ length: 60 }, (_, seed) => seed))(
    'caminho sorteado %i fecha a região',
    (seed) => {
      let s = seed + 1;
      const random: Random = () => (s = (s * 48271) % 2147483647) / 2147483647;
      const marks: Mark[] = seed % 2 ? ['nara', 'fita-de-lio', 'sino'] : ['livro-queimado', 'promessa'];
      const run = play(
        arrive(marks),
        (options) => options[Math.floor(random() * (options.length + 1))] ?? null,
        random,
        { lamp: seed % 3 === 0 },
      );
      expect(run.ending).toBe('quill');
      expect(run.state.memory).toBeLessThanOrEqual(4);
    },
  );
});
