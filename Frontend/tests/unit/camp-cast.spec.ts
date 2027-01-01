import { describe, expect, it } from 'vitest';
import { campCast, CAMP_SEATS } from '~/features/adventure/composables/campCast';

const bonds = [
  { name: 'Bram', level: 1 },
  { name: 'Nara', level: 4 },
  { name: 'Gloin', level: 3 },
  { name: 'Korga', level: 2 },
  { name: 'Pip', level: 2 },
  { name: 'Ivo', level: 0 },
];

describe('Quem senta em volta do fogo', () => {
  it('quem fala primeiro, depois os laços mais fortes, até cinco', () => {
    expect(campCast(['narrador', 'aldren', 'dorn'], bonds)).toEqual([
      'aldren',
      'nara',
      'gloin',
      'korga',
      'pip',
    ]);
  });

  it('quem está falando entra mesmo com a roda cheia', () => {
    const cast = campCast(['nara', 'gloin', 'korga', 'pip', 'bram', 'lio'], bonds, 'lio');
    expect(cast).toHaveLength(CAMP_SEATS);
    expect(cast.at(-1)).toBe('lio');
  });

  it('com um lugar guardado, a roda tem um a menos', () => {
    const cast = campCast(
      ['nara', 'gloin', 'korga', 'pip', 'bram', 'lio'],
      bonds,
      'lio',
      CAMP_SEATS - 1,
    );
    expect(cast).toEqual(['nara', 'gloin', 'korga', 'lio']);
  });

  it('sem conversa nem laços, o herói fica só; Bartô tem o boneco dele', () => {
    expect(campCast(['narrador'], [])).toEqual([]);
    expect(campCast(['sapo'], [], 'sapo')).toEqual(['barto']);
  });
});
