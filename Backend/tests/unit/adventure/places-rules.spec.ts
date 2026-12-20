import {
  completeFocus,
  enterRegion,
  newCampaign,
  resolveDecision,
} from '../../../src/adventure/rules/campaign.util';
import { placesOf, visitPlace } from '../../../src/adventure/rules/places.util';

const inSwamp = () => ({ ...enterRegion(newCampaign(), 'swamp'), focusDone: 4 });
const status = (state: ReturnType<typeof inSwamp>, id: string) =>
  placesOf(state, false).find((p) => p.id === id)?.status;

describe('lugares antigos', () => {
  it('só abrem com a relíquia da região que os destrava', () => {
    const state = inSwamp();
    expect(status(state, 'fenda')).toBe('open');
    expect(status(state, 'forja')).toBe('locked');
    expect(() => visitPlace(state, 'forja', false)).toThrow();
    expect(placesOf(newCampaign(), false).map((p) => p.id)).toEqual(['fenda']);
  });

  it('a visita conta as cenas sem andar na trilha, e a escolha volta na segunda', () => {
    const first = completeFocus(visitPlace(inSwamp(), 'fenda', false), 'gather', () => 0.5);
    expect(first.state).toMatchObject({ focusDone: 4, outing: 'fenda' });
    const chosen = resolveDecision(first.state, 'plant', () => 0.5).state;
    const second = completeFocus(chosen, 'gather', () => 0.5);
    expect(second.camp.scene?.lines.map((l) => l.text).join(' ')).toContain('broto');
    expect(second.state).toMatchObject({ focusDone: 4, outing: null });
    expect(status(second.state, 'fenda')).toBe('done');
  });
});
