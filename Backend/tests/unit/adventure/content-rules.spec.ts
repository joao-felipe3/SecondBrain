import { PLACE_DECISIONS, PLACES } from '../../../src/adventure/content/places.content';
import { CHAIN } from '../../../src/adventure/content/chain.content';
import { contentOf, REGION_ORDER } from '../../../src/adventure/content/regions';

/** as marcas de final ficam guardadas para a temporada 2 */
const FOR_LATER = ['final-inteiro', 'final-rachado', 'final-desarmado'];
const RULE_KEYS = ['when', 'needs', 'herbsWith', 'removes'];

const set = new Set<string>();
const read = new Set<string>();
const spoken: string[] = [];

function walk(value: unknown, key: string, inRule: boolean): void {
  if (typeof value === 'string') {
    if (inRule) read.add(value);
    else if (key === 'mark') set.add(value);
    return;
  }
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) return value.forEach((item) => walk(item, key, inRule));
  const line = value as { who?: string; text?: string };
  if (line.who && line.who !== 'narrador' && line.text) spoken.push(line.text);
  for (const [name, item] of Object.entries(value)) walk(item, name, inRule || RULE_KEYS.includes(name));
}

REGION_ORDER.forEach((region) => walk(contentOf({ region, version: 2 }), '', false));

walk([PLACES, PLACE_DECISIONS], '', false);

// a Crônica também lê as marcas (AV37)
CHAIN.forEach((c) => read.add(c.mark));

describe('conteúdo da aventura', () => {
  it('toda marca gravada é lida em alguma cena, escolha ou final', () => {
    expect([...set].filter((mark) => !read.has(mark) && !FOR_LATER.includes(mark))).toEqual([]);
  });

  it('cada fala tem no máximo duas frases; reticências são pausa', () => {
    expect(spoken.filter((text) => (text.match(/[.!?]+(\s|$)/g)?.length ?? 0) > 2)).toEqual([]);
  });
});
