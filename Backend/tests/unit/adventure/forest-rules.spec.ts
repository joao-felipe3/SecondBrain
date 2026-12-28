import type {
  BossOutcome,
  CampaignState,
  DecisionId,
  Mark,
  MarkRule,
  Random,
} from '../../../src/adventure/adventure.types';
import { FOREST_V2 } from '../../../src/adventure/content/forest.content';
import {
  type Camp,
  completeFocus,
  endingFor,
  endingStory,
  lightLamp,
  mapStops,
  newCampaign,
  resolveDecision,
  revealedShare,
  viewDecision,
} from '../../../src/adventure/rules/campaign.util';

const low: Random = () => 0; // dado 1, saque menor
const high: Random = () => 0.99; // dado 20, saque maior
/** o dado cai exatamente neste número */
const rolls =
  (n: number): Random =>
  () =>
    (n - 1) / 20;

type Choices = Partial<Record<DecisionId, string | null>>;

/** Joga a floresta inteira; decisão fora de `choices` é pausa pulada. */
function play(choices: Choices, random: Random = high) {
  let state = newCampaign();
  const camps: Camp[] = [];
  for (let focus = 1; focus <= FOREST_V2.tuning.length; focus += 1) {
    const step = completeFocus(state, 'gather', random);
    state = step.state;
    camps.push(step.camp);
    if (state.pendingDecision) {
      state = resolveDecision(state, choices[state.pendingDecision] ?? null, random).state;
    }
  }
  const told = (focus: number) => camps[focus - 1].scene!.lines.map((l) => l.text).join(' ');
  return { state, told, boss: camps[10], ending: camps[11].ending! };
}

const at = (pendingDecision: DecisionId, extra: Partial<CampaignState> = {}): CampaignState => ({
  ...newCampaign(),
  pendingDecision,
  ...extra,
});
const after = (focusDone: number, marks: Mark[], herbs = 2) =>
  completeFocus({ ...newCampaign(), focusDone, marks, herbs }, 'gather', low);

describe('Floresta, versão 2: o roteiro', () => {
  it('tem 12 focos, com quatro decisões fixas; a quinta depende de Grolm', () => {
    const { scenes, tuning, decisions } = FOREST_V2;
    expect(scenes.map((s) => s.focus)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(tuning.length).toBe(12);
    expect(scenes.filter((s) => s.decision).map((s) => [s.focus, s.decision])).toEqual([
      [3, 'scout'],
      [5, 'trap'],
      [7, 'bridge'],
      [9, 'voice'],
    ]);
    expect(Object.keys(decisions)).toHaveLength(5);
  });

  it('toda marca gravada muda alguma cena, um preço ou um final', () => {
    const { scenes, decisions, endings } = FOREST_V2;
    const named = (rule?: MarkRule): Mark[] =>
      !rule ? [] : typeof rule === 'string' ? [rule] : [...(rule.any ?? []), ...(rule.none ?? [])];
    const deeds = Object.values(decisions).flatMap((d) => [...d.options, d.skip]);
    const written = [
      ...deeds.flatMap((d) => [d.mark, d.check?.onFail?.mark]),
      ...scenes.flatMap((s) => s.variants.map((v) => v.boss?.mark)),
    ].filter(Boolean);
    const read = [
      ...scenes.flatMap((s) => [...s.variants, ...(s.also ?? [])].flatMap((v) => named(v.when))),
      ...Object.values(endings).flatMap((e) => (e.also ?? []).flatMap((x) => named(x.when))),
      ...Object.values(decisions).flatMap((d) => d.options.map((o) => o.herbsWith?.mark)),
    ];
    expect(new Set(written).size).toBe(13);
    for (const mark of written) expect(read).toContain(mark);
  });

  it('toda escolha grava marca ou mexe num laço, e cada fala tem no máximo 2 frases', () => {
    const { scenes, decisions, endings } = FOREST_V2;
    for (const option of Object.values(decisions).flatMap((d) => d.options)) {
      expect(option.mark ?? option.bonds).toBeDefined();
    }
    const lines = [
      ...scenes.flatMap((s) => [...s.variants, ...(s.also ?? [])].flatMap((v) => v.lines)),
      ...Object.values(endings).flatMap((e) => [...e.lines, ...(e.also ?? []).flatMap((x) => x.lines)]),
    ];
    const long = lines.filter((l) => (l.text.match(/[.!?](?=\s|$)/g) ?? []).length > 2);
    expect(long.map((l) => l.text)).toEqual([]);
  });

  it('só as decisões 1 e 3 avisam que alguém vai se lembrar', () => {
    const warned = Object.values(FOREST_V2.decisions).flatMap((d) =>
      d.options.filter((o) => o.remembers).map((o) => o.id),
    );
    expect(warned).toEqual(['help', 'tell', 'spare']);
  });

  it('Nara aparece em convívio e diálogo antes do risco no foco 9 (AV28)', () => {
    const beforeRisk = FOREST_V2.scenes.filter((s) => s.focus < 9);
    const campLines = beforeRisk.find((s) => s.focus === 4)!.variants[0].lines;
    expect(campLines.map((l) => l.text).join(' ')).toContain('Nara');
    const trailVariants = beforeRisk.find((s) => s.focus === 6)!.variants;
    for (const variant of trailVariants) {
      expect(variant.lines.some((l) => l.who === 'nara')).toBe(true);
    }
  });
});

describe('Floresta, versão 2: ervas e lamparina', () => {
  it('a bolsa leva no máximo 6 ervas, e o acampamento conta só as que couberam', () => {
    const step = completeFocus({ ...newCampaign(), herbs: 5 }, 'gather', high);
    expect(step.state.herbs).toBe(6);
    expect(step.camp.herbsGained).toBe(1);
    expect(step.camp.bagFull).toBe(true);
    // com espaço para tudo, nada se diz sobre a bolsa
    expect(completeFocus({ ...newCampaign(), herbs: 0 }, 'gather', high).camp.bagFull).toBe(false);
  });

  it('procurar com luz custa 5 ervas, ou 3 para quem guardou a luz', () => {
    const price = (state: CampaignState) => viewDecision(state)!.options[0];
    expect(price(at('voice', { herbs: 4 }))).toMatchObject({ herbs: -5, available: false });
    const saved = at('voice', { herbs: 4, marks: ['luz-guardada'] });
    expect(price(saved)).toMatchObject({ herbs: -3, available: true });
    expect(resolveDecision(saved, 'light', low).state.herbs).toBe(1);
  });

  it('com a bolsa cheia, só quem guardou a luz paga o vislumbre e a busca', () => {
    const lit = (marks: Mark[]) => lightLamp(at('voice', { herbs: 6, marks }));
    expect(viewDecision(lit(['tome']))!.options[0].available).toBe(false);
    expect(viewDecision(lit(['luz-guardada']))!.options[0].available).toBe(true);
  });

  it('a lamparina mostra o vislumbre; no escuro, Brasa não escolhe', () => {
    const state = at('voice', { herbs: 3 });
    expect(viewDecision(state)!.omen).toContain('não escolhe');
    expect(viewDecision(lightLamp(state))!.omen).toContain('Duas cadeiras acesas');
    expect(viewDecision(at('trap'))!.omen).toBeNull();
    expect(viewDecision(at('scout', { lampLit: true }))!.omen).toBeNull();
  });
});

describe('Floresta, versão 2: decisões', () => {
  it('Tomé tratado mostra a vala e rende mais; o goblin preso faz a trilha render menos', () => {
    expect(after(5, ['tome']).camp.herbsGained).toBe(3);
    expect(after(5, ['frieza']).camp.herbsGained).toBe(1);
    expect(after(5, []).camp.herbsGained).toBe(2);
  });

  it('o goblin solto ajuda, ou foge com uma erva que volta no foco 10', () => {
    const trap = at('trap', { herbs: 3 });
    expect(resolveDecision(trap, 'free', rolls(8)).state).toMatchObject({
      herbs: 3,
      marks: ['fiapo'],
    });
    const fled = resolveDecision(trap, 'free', rolls(7));
    expect(fled).toMatchObject({ roll: 7, success: false });
    expect(fled.state).toMatchObject({ herbs: 2, marks: ['goblin-fugiu'] });

    const gate = after(9, ['goblin-fugiu']);
    expect(gate.camp.herbsGained).toBe(3);
    expect(gate.camp.scene!.lines.at(-1)!.text).toContain('fio vermelho');
  });

  it('a verdade aproxima Bram, e o laço Leal baixa o dado da busca no escuro', () => {
    const told = resolveDecision(at('bridge'), 'tell', low);
    expect(told.remembers).toBe('Bram vai se lembrar disso.');
    expect(told.state.bonds.bram).toBe(3);

    const voice: CampaignState = { ...told.state, pendingDecision: 'voice' };
    expect(viewDecision({ ...voice, lampLit: true })!.options[1]).toMatchObject({ target: 9 });
    expect(resolveDecision(voice, 'dark', rolls(9)).state.marks).toContain('nara');
    expect(resolveDecision(at('voice'), 'dark', rolls(9)).state.marks).not.toContain('nara');
    expect(resolveDecision(at('voice'), 'dark', rolls(11)).state.marks).toContain('nara');
  });

  it('pular nunca tira ervas, e conta quem decidiu', () => {
    const skipped = (id: DecisionId, random = low) => resolveDecision(at(id), null, random);
    for (const id of Object.keys(FOREST_V2.decisions) as DecisionId[]) {
      expect(skipped(id).state.herbs).toBe(newCampaign().herbs);
      expect(skipped(id).remembers).toBeNull();
    }
    expect(skipped('scout')).toMatchObject({ decider: 'brasa', state: { marks: [] } });
    expect(skipped('trap')).toMatchObject({ decider: 'brasa', state: { marks: [] } });
    expect(skipped('bridge')).toMatchObject({ decider: 'brasa', state: { bonds: { bram: 2 } } });
    // pular nunca perde a Nara, nem com o dado ruim (AV39)
    expect(skipped('voice')).toMatchObject({ decider: 'bram', state: { marks: ['nara'] } });
    expect(skipped('voice').text).toContain('volta com ela');
    expect(skipped('voice', high).state.marks).toEqual(['nara']);
    expect(skipped('grolm')).toMatchObject({ decider: 'bram', state: { marks: ['grolm-preso'] } });
  });

  it('os laços não passam de 0 nem de 4', () => {
    const full = at('voice', { bonds: { nara: 4, bram: 4 }, herbs: 6 });
    expect(resolveDecision(full, 'light', low).state.bonds).toEqual({ nara: 4, bram: 4 });
    const none = at('voice', { bonds: { nara: 0, bram: 0 } });
    expect(resolveDecision(none, 'bell', low).state.bonds.bram).toBe(0);
  });
});

describe('Floresta, versão 2: Grolm', () => {
  const cases: [Mark[], BossOutcome][] = [
    [['fiapo'], 'surrendered'],
    [['segredo-grolm', 'nara'], 'surrendered'],
    [['fiapo', 'sino'], 'surrendered'],
    [['nara', 'frieza'], 'defeated'],
    [['tome', 'sino'], 'defeated'],
    [['sino', 'luz-guardada', 'frieza'], 'fled'],
    [['luz-guardada', 'goblin-fugiu'], 'fled-with-clapper'],
    [[], 'fled-with-clapper'],
  ];
  it.each(cases)('com %j, termina %s', (marks, outcome) => {
    const { state, camp } = after(10, marks);
    expect(camp.bossOutcome).toBe(outcome);
    expect(camp.decision).toBe(outcome === 'surrendered' ? 'grolm' : null);
    expect(state.marks.includes('badalo-levado')).toBe(outcome === 'fled-with-clapper');
  });

  it('a decisão de Grolm dá indício em cena e no vislumbre da lamparina (AV26)', () => {
    const surrendered = after(10, ['fiapo']);
    expect(surrendered.camp.scene!.lines.map((l) => l.text).join(' ')).toContain('Minas');
    expect(viewDecision(at('grolm', { lampLit: true }))!.omen).toContain('Orvalho');
  });

  it('a decisão deixada em aberto vira a de Bram no foco seguinte', () => {
    const { state, camp } = completeFocus(after(10, ['fiapo']).state, 'gather', low);
    expect(state.marks).toContain('grolm-preso');
    expect(camp.ending!.lines.map((l) => l.text).join(' ')).toContain('Orvalho fez justiça');
  });
});

describe('Floresta, versão 2: finais', () => {
  it('a verdade e Nara encontrada dão as duas cadeiras', () => {
    const { state, ending, told } = play({
      scout: 'help',
      trap: 'ask',
      bridge: 'tell',
      voice: 'light',
      grolm: 'free',
    });
    expect(state.marks).toEqual(['tome', 'segredo-grolm', 'verdade-bram', 'nara', 'grolm-livre']);
    expect(state.bonds).toEqual({ nara: 2, bram: 4 });
    expect(ending).toMatchObject({ id: 'two-chairs', relic: 'O Mapa Inteiro' });
    expect(endingStory(ending)).toContain('Nara: "Eu sei. Eu contei."');
    expect(endingStory(ending)).toContain('sumiu rumo às Minas');
    expect(told(4)).toContain('toca o sino aos domingos');
    expect(told(8)).toContain('Obrigado por não mentir');
    expect(ending).not.toHaveProperty('also');
  });

  it('com Nara de volta, Bram poupado não se afasta; sem ela, o laço cai', () => {
    const found = play({ bridge: 'spare', voice: 'light' });
    expect(found.state.bonds.bram).toBe(2);
    expect(endingStory(found.ending)).toContain('Nara conta a Bram');

    const alone = play({ trap: 'ask', bridge: 'spare', voice: 'dark' }, low);
    expect(alone.state.bonds.bram).toBe(1); // subiu por procurar, caiu ao descobrir
    expect(endingStory(alone.ending)).toContain('Bram: "Você sabia que fazia três anos."');
  });

  it('ir ao sino salva Orvalho, e a irmã de Tomé toca', () => {
    const { ending, told, boss } = play({ scout: 'keep', trap: 'leave', voice: 'bell' }, low);
    expect(boss.bossOutcome).toBe('fled');
    expect(told(12)).toContain('até as mãos doerem');
    expect(ending.id).toBe('empty-chair');
    expect(ending.hook).toContain('lenço vermelho');
  });

  it('quem pula tudo chega ao fim com Nara, sem nunca perdê-la', () => {
    const { state, ending } = play({}, low);
    expect(state.marks).toContain('nara');
    expect(ending.companions).toContain('nara');
  });

  it('todo caminho possível fecha a região sem contradição', () => {
    let paths: CampaignState[] = [newCampaign()];
    for (let focus = 1; focus <= 12; focus += 1) {
      const next = new Map<string, CampaignState>();
      for (const before of paths) {
        for (const random of [low, high]) {
          const { state } = completeFocus(before, 'gather', random);
          const options = state.pendingDecision
            ? [
                null,
                ...viewDecision(state)!
                  .options.filter((o) => o.available)
                  .map((o) => o.id),
              ]
            : [undefined];
          for (const id of options) {
            const s = id === undefined ? state : resolveDecision(state, id, random).state;
            next.set(JSON.stringify(s), s);
          }
        }
      }
      paths = [...next.values()];
    }
    expect(paths.length).toBeGreaterThan(100);
    for (const { marks, herbs, bonds } of paths) {
      const has = (m: Mark) => marks.includes(m);
      expect(herbs).toBeLessThanOrEqual(6);
      expect([0, 1, 2, 3, 4]).toEqual(expect.arrayContaining([bonds.bram, bonds.nara]));
      expect(has('nara') && has('sino')).toBe(false);
      expect(has('badalo-levado') && endingFor(2, marks) === 'two-chairs').toBe(false);
      expect(has('badalo-levado') && has('sino')).toBe(false);
      expect(has('grolm-livre') || has('grolm-preso')).toBe(has('fiapo') || has('segredo-grolm'));
    }
  });
});

describe('Floresta, versão 2: mapa', () => {
  it('se abre em 12 trechos', () => {
    expect(mapStops({ ...newCampaign(), focusDone: 1 }).map((s) => s.title)).toEqual([
      'A carta',
      ...Array(11).fill(null),
    ]);
    expect(revealedShare({ ...newCampaign(), focusDone: 6 })).toBe(0.5);
  });
});
