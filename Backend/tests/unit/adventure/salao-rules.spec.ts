import type { CampaignState, Mark } from '../../../src/adventure/adventure.types';
import { contentOf, REGION_ORDER } from '../../../src/adventure/content/regions';
import {
  completeFocus,
  enterRegion,
  newCampaign,
  resolveDecision,
  viewDecision,
} from '../../../src/adventure/rules/campaign.util';
import { echoOf } from '../../../src/adventure/rules/echo.util';

const salao = (patch: Partial<CampaignState> = {}): CampaignState => ({
  ...enterRegion(newCampaign(), 'salao'),
  ...patch,
});

/** joga a região inteira, escolhendo a opção pedida ou pulando a pausa */
function play(start: CampaignState, choose: Record<string, string> = {}) {
  let state = start;
  const titles: string[] = [];
  for (let i = 0; i < 40 && (state.focusDone < 20 || state.side); i++) {
    const done = completeFocus(state, 'gather', () => 0.99);
    state = done.state;
    titles.push(done.camp.scene?.title ?? '');
    if (state.pendingDecision)
      state = resolveDecision(state, choose[state.pendingDecision] ?? null, () => 0.99).state;
  }
  return { state, titles };
}

/** marcas de quem procurou quase tudo nas quatro regiões */
const SOUGHT: Mark[] = [
  'verdade-bram',
  'molde-gloin',
  'pagina',
  'cancao-verdade',
  'partitura-achada',
  'nara',
  'fita-de-lio',
  'rosto-de-lio',
];

/** e o que foi dito nas conversas que contam */
const SAID = { commission: 'you-knew', guilt: 'heard', portico: 'aldren', wall: 'lio' };

describe('o Salão Vazio', () => {
  it('é a quinta região, depois das Ruínas', () => {
    expect(REGION_ORDER[REGION_ORDER.length - 1]).toBe('salao');
    const { scenes, tuning } = contentOf({ version: 2, region: 'salao' });
    expect(scenes.map((s) => s.focus)).toEqual(Array.from({ length: tuning.length }, (_, i) => i + 1));
  });

  it('a Nara que ficou chega sozinha, três focos depois do fim, uma vez só', () => {
    let state = play(salao({ marks: ['nara-fica'] })).state;
    const titles = [1, 2, 3, 4].map(() => {
      const done = completeFocus(state, 'gather', () => 0.99);
      state = done.state;
      return done.camp.scene?.title ?? '';
    });
    expect(titles).toEqual(['', '', 'O lenço no encosto', '']);
    expect(state.marks).toContain('nara-voltou');
  });

  it('o Eco soma marcas e respostas', () => {
    expect(echoOf({ marks: [], answers: {} })).toBe(0);
    expect(echoOf({ marks: ['nara'], answers: { wall: 'lio', portico: null } })).toBe(3);
  });

  it('quem não procurou nada luta com o Cavaleiro Inteiro', () => {
    const { state } = play(salao());
    expect(state.marks).toContain('final-inteiro');
    expect(state.marks).not.toContain('mao-estendida');
  });

  it('com meio Eco, a armadura racha e a mão estendida decide o final', () => {
    const half = salao({ marks: ['verdade-bram', 'pagina', 'cancao-verdade', 'fita-de-lio', 'nara'] });
    expect(play(half, { helm: 'offer', chair: 'wait' }).state.marks).toContain('final-rachado');
    expect(play(half, { helm: 'finish' }).state.marks).toContain('final-inteiro');
  });

  it('com o Eco alto e um laço Leal, Aldren se desarma sem decisão no elmo', () => {
    const { state } = play(
      salao({ marks: SOUGHT, answers: SAID, bonds: { bram: 3, nara: 4, gloin: 3 } }),
    );
    expect(state.marks).toContain('final-desarmado');
    expect(state.answers?.helm).toBeUndefined();
  });

  it('o mesmo Eco sem laço Leal fica no Rachado', () => {
    // direto no chefe: ao longo da região os laços sobem
    const at = salao({
      focusDone: 17,
      marks: SOUGHT,
      answers: SAID,
      bonds: { bram: 1, nara: 2, gloin: 2 },
    });
    expect(completeFocus(at, 'hunt', () => 0.5).camp.bossOutcome).toBe('cracked');
  });

  it('só quem tem laço Próximo pode falar primeiro', () => {
    let state = salao({ focusDone: 15, bonds: { bram: 2, nara: 2, gloin: 1 } });
    state = completeFocus(state, 'hunt', () => 0.5).state;
    const ids = viewDecision(state)!.options.map((o) => o.id);
    expect(ids).toContain('bram');
    expect(ids).not.toContain('gloin');
    expect(ids).not.toContain('nara');
  });

  it('remendar o estandarte gasta um foco a mais', () => {
    const mended = play(salao(), { banner: 'mend' });
    expect(mended.titles).toContain('O remendo');
    expect(mended.titles).toHaveLength(21);
    expect(play(salao()).titles).toHaveLength(20);
  });
});

describe('O Retorno', () => {
  it('abre o acampamento com a volta e sobe o Eco no máximo duas vezes', () => {
    let state = salao();
    const before = echoOf(state);
    for (let i = 0; i < 3; i++) {
      const done = completeFocus(state, 'gather', () => 0.99, true);
      expect(done.camp.scene?.lines[0]?.text).toContain('Você voltou.');
      state = done.state;
    }
    expect(echoOf(state)).toBe(before + 2);
  });

  it('não aparece para quem não ficou parado', () => {
    const done = completeFocus(salao(), 'gather', () => 0.99);
    expect(done.camp.scene?.lines.map((l) => l.text).join(' ')).not.toContain('Você voltou.');
    expect(done.state.returns).toBeUndefined();
  });
});
