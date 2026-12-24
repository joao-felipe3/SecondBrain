import { EvolutionProjectsService } from '@src/evolution/services/evolution-projects.service';
import type { PaceService } from '@src/projects/services/strategy/pace.service';
import { InMemoryProjectRepository } from '../helpers/repositories';

const oid = (n: number) => String(n).padStart(24, '0');
const pace = (done: number, total: number, planned: number | null, deadline: string | null = null) => ({
  forecast: { doneHours: done, totalHours: total, weeklyPlanned: planned === null ? 0 : 5, deadline },
  curve: { points: planned === null ? [] : [{ planned: 1 }, { planned }] },
});

describe('EvolutionProjectsService', () => {
  const view = (seed: Array<Record<string, unknown>>, overview: (id: string) => unknown) => {
    const projects = new InMemoryProjectRepository();
    projects.seed(...seed);
    const getOverviews = jest.fn(async (rows: Array<{ id: string }>) =>
      rows.map(({ id }) => overview(id)),
    );
    return new EvolutionProjectsService(projects, { getOverviews } as unknown as PaceService).view();
  };

  it('mostra o feito e o plano de hoje, com o prazo mais perto primeiro', async () => {
    const byId: Record<string, unknown> = {
      [oid(1)]: pace(30, 100, 31),
      [oid(2)]: pace(62, 100, 68, '2027-03-05T00:00:00.000Z'),
      [oid(3)]: pace(10, 40, null, '2027-02-01T00:00:00.000Z'),
    };
    const { projects, unmeasured } = await view(
      [
        { id: oid(1), name: 'Sem prazo' },
        { id: oid(2), name: 'Monografia' },
        { id: oid(3), name: 'Sem horas por semana' },
      ],
      (id) => byId[id],
    );
    expect(projects.map(({ name, done, planned }) => [name, done, planned])).toEqual([
      ['Sem horas por semana', 25, null],
      ['Monografia', 62, 68],
      ['Sem prazo', 30, 31],
    ]);
    expect(unmeasured).toEqual([]);
  });

  it('deixa de fora rotina e fechados, separa o que não dá para medir e aguenta um que falha', async () => {
    const { projects, unmeasured } = await view(
      [
        { id: oid(1), name: 'Cotidiano', kind: 'routine' },
        { id: oid(2), name: 'Antigo', status: 'archived' },
        { id: oid(3), name: 'Terminado', status: 'completed' },
        { id: oid(4), name: 'Ideia solta' },
        { id: oid(5), name: 'Quebrado' },
        { id: oid(6), name: 'Em curso' },
      ],
      (id) => {
        if (id === oid(5)) return null;
        return id === oid(4) ? pace(0, 0, null) : pace(5, 10, 4);
      },
    );
    expect(projects.map(({ name }) => name)).toEqual(['Em curso']);
    expect(unmeasured).toEqual([{ id: oid(4), name: 'Ideia solta' }]);
  });
});
