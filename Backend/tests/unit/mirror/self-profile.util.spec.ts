import { cleanSelfProfile } from '@src/mirror/rules/self-profile.util';

describe('o que a pessoa conta de si (item 27)', () => {
  it('guarda só valores conhecidos, sem repetir e na ordem da lista', () => {
    const limits = ['interruptions', 'inventado', 'little-time', 'interruptions'];
    expect(cleanSelfProfile({ goal: '  Terminar o TCC ', limits, bestTime: 'morning' })).toEqual({
      goal: 'Terminar o TCC',
      limits: ['little-time', 'interruptions'],
      bestTime: 'morning',
    });
  });

  it('cada pergunta pode ficar sem resposta; sem nenhuma, não há o que guardar', () => {
    expect(cleanSelfProfile({ bestTime: 'varies' })).toEqual({
      goal: null,
      limits: [],
      bestTime: 'varies',
    });
    expect(cleanSelfProfile({ goal: '   ', limits: [], bestTime: null })).toBeNull();
    expect(cleanSelfProfile({ bestTime: 'inventado' })).toBeNull();
  });
});
