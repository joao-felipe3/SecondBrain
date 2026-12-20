import { describe, expect, it } from 'vitest';
import { companionsBack, presentVignettes } from '~/features/hall/composables/useHallRoster';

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

describe('quem voltou ao longo da campanha', () => {
  const view = (region: string, marks: string[] = []) => ({ region, marks, ending: null }) as never;

  it('seguir viagem não esvazia o Saguão', () => {
    expect(companionsBack(view('mines', ['nara']))).toEqual(['bram', 'nara']);
  });

  it('cada região deixada para trás devolve os seus', () => {
    const back = companionsBack(view('ruins', ['nara-resgatada']));
    expect(back).toEqual(['bram', 'gloin', 'korga', 'pip', 'nara']);
    const hall = presentVignettes(back);
    expect(hall).toEqual(expect.arrayContaining(['dwarf-crate', 'board-readers']));
    expect(hall).not.toContain('stair-bard');
  });
});
