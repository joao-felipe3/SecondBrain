import { describe, expect, it } from 'vitest';
import { presentVignettes } from '~/features/hall/composables/useHallRoster';

describe('quem está no Saguão', () => {
  it('começa só com Agda, Brasa e a folha do balcão', () => {
    expect(presentVignettes([])).toEqual(['receptionist', 'hearth-cat', 'counter-ledger']);
  });

  it('a mesa do mapa volta com Nara e Bram', () => {
    expect(presentVignettes(['nara', 'bram'])).toContain('planners-table');
  });

  it('não desenha a Nara quando só o Bram voltou', () => {
    expect(presentVignettes(['bram'])).not.toContain('planners-table');
  });
});
