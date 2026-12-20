import { CHAIN, chainOf } from '../../../src/adventure/content/chain.content';
import type { Ending } from '../../../src/adventure/adventure.types';
import { contentOf, REGION_ORDER } from '../../../src/adventure/content/regions';
import { endingStory } from '../../../src/adventure/rules/campaign.util';

describe('cadeia de causa e efeito (AV37)', () => {
  it('só tem marcas que as regiões gravam e leem', () => {
    const text = REGION_ORDER.map((region) => JSON.stringify(contentOf({ region, version: 2 }))).join(
      ' ',
    );
    for (const { mark } of CHAIN) expect(text.split(`"${mark}"`).length).toBeGreaterThan(2);
  });

  it('conta só o que a região fez e o que o jogador escolheu', () => {
    expect(chainOf('mines', ['tome', 'ordem-de-aldren'])).toEqual([
      'Você leu a ordem de Aldren, e Dorn parou sozinho.',
    ]);
    expect(chainOf('mines', [])).toEqual([]);
  });

  it('entra na crônica depois do epílogo', () => {
    const ending = { lines: [{ who: 'narrador', text: 'Fim.' }] } as Ending;
    expect(endingStory(ending, ['Você fez X, e Y.'])).toBe(
      'Fim. O que o caminho deixou: Você fez X, e Y.',
    );
    expect(endingStory(ending)).toBe('Fim.');
  });
});
