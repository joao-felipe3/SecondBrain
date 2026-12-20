import {
  completeFocus,
  newCampaign,
  resolveDecision,
  viewDecision,
} from '../../../src/adventure/rules/campaign.util';

/** Floresta v2, no foco da voz: o dado de "procurar no escuro" falha com 0. */
function atTheVoice() {
  let state = newCampaign(2);
  for (let i = 0; i < 12 && state.pendingDecision !== 'voice'; i++) {
    state = completeFocus(state, 'gather', () => 0.99).state;
    if (state.pendingDecision && state.pendingDecision !== 'voice')
      state = resolveDecision(state, null, () => 0.99).state;
  }
  return state;
}

describe('perda sem culpa (AV39)', () => {
  it('um dado ruim perde a Nara na escolha de procurar no escuro', () => {
    const lost = resolveDecision(atTheVoice(), 'dark', () => 0);
    expect(lost.success).toBe(false);
    expect(lost.state.marks).not.toContain('nara');
  });

  it('no Modo Gentil o dado não a perde', () => {
    const kept = resolveDecision(atTheVoice(), 'dark', () => 0, true);
    expect(kept.success).toBe(false);
    expect(kept.state.marks).toContain('nara');
  });
});

describe('decisão importante (AV39)', () => {
  it('a pausa da voz avisa que é importante, e a de um achado comum não', () => {
    const state = atTheVoice();
    expect(state.pendingDecision).toBe('voice');
    expect(viewDecision(state)?.weighty).toBe(true);
    expect(viewDecision({ ...state, pendingDecision: 'scout' })?.weighty).toBe(false);
  });
});
