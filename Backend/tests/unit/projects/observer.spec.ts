import { ObserverService } from '../../../src/projects/observer/observer.service';
import {
  dependencyFindings,
  paceFindings,
  riskFindings,
} from '../../../src/projects/observer/observer.util';

const forecast = (over = {}) =>
  ({
    status: 'on_track',
    weeklyPlanned: 8,
    requiredWeekly: 8,
    currentWave: null,
    ...over,
  }) as never;
const item = (bucket: string, state: string | null, description = 'Perder o ritmo') => ({
  bucket,
  reading: state ? { state, detail: '2 de 4 h' } : null,
  risk: { description },
});

describe('observador', () => {
  it('projeto no prazo, sem sinais e sem ciclos não tem achado', () => {
    expect(paceFindings(forecast())).toEqual([]);
    expect(riskFindings({ items: [item('watching', 'ok')] } as never)).toEqual([]);
    expect(dependencyFindings([{ label: 'Onda 1', map: { cycleEdges: 0 } }])).toEqual([]);
  });

  it('aponta atraso com as horas necessárias e a onda vencida', () => {
    const out = paceFindings(
      forecast({
        status: 'late',
        requiredWeekly: 12,
        currentWave: { waveNumber: 2, delayDays: 5 },
      }),
    );
    expect(out).toHaveLength(2);
    expect(out[0].suggestion).toContain('12h por semana');
    expect(out[1].message).toContain('Onda 2');
  });

  it('separa sinal disparado, pergunta pendente e riscos sem decisão', () => {
    const out = riskFindings({
      items: [
        item('triggered', 'triggered'),
        item('triggered', 'ask'),
        item('decide', null),
        item('closed', null),
      ],
    } as never);
    expect(out.map((f) => f.level)).toEqual(['warn', 'info', 'info']);
    expect(out[2].message).toContain('1 risco esperando');
  });

  it('aponta dependências em círculo', () => {
    expect(dependencyFindings([{ label: 'Onda 1', map: { cycleEdges: 2 } }])[0].message).toContain(
      'Onda 1: 2',
    );
  });

  it('uma conferência que falha não esconde as outras, e os avisos vêm primeiro', async () => {
    const pace = {
      getOverview: jest.fn().mockRejectedValue(new Error('sem dados')),
      getDependencyMap: jest
        .fn()
        .mockResolvedValue({ waves: [{ label: 'Onda 1', map: { cycleEdges: 1 } }] }),
    };
    const risks = { board: jest.fn().mockResolvedValue({ items: [item('decide', null)] }) };
    const report = await new ObserverService(pace as never, risks as never).report('p1');
    expect(report.unavailable).toEqual(['pace']);
    expect(report.findings.map((f) => f.kind)).toEqual(['dependency', 'risk']);
  });
});
