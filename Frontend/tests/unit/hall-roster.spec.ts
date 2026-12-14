import { describe, expect, it } from 'vitest';
import { presentVignettes } from '~/features/hall/composables/useHallRoster';

describe('quem está no Saguão', () => {
  it('começa só com Agda, Brasa e a folha do balcão', () => {
    expect(presentVignettes([])).toEqual(['receptionist', 'hearth-cat', 'counter-ledger']);
  });

  it('a mesa do mapa volta com Nara e Bram', () => {
    expect(presentVignettes(['nara', 'bram'])).toContain('planners-table');
  });

  it('só com o Bram, a mesa é a variante sem a Nara', () => {
    expect(presentVignettes(['bram'])).toContain('planners-table-bram');
    expect(presentVignettes(['bram'])).not.toContain('planners-table');
    expect(presentVignettes(['nara', 'bram'])).not.toContain('planners-table-bram');
  });
});
