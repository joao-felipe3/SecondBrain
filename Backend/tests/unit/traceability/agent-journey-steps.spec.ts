import { insertAgentStep, type AgentStep } from '../../../src/projects/agent/agent.types';
import { previewWaves } from '../../../src/projects/services/strategy/utils/wave-preview.util';
import { wbsPackages } from '../../../src/projects/utils/wbs-packages.util';
import { BalanceStep } from '../../../src/traceability/agent/balance.step';
import { draftPackages } from '../../../src/traceability/agent/journey-draft.util';
import { JourneyStep } from '../../../src/traceability/agent/journey.step';

const pid = '6b15fcc58ab09ab00647b03b';
const nodes = [
  {
    name: 'Base',
    children: [
      { name: 'Pinyin', estimatedHours: 40 },
      { name: 'Radicais', estimatedHours: 40 },
    ],
  },
] as never[];
const records = [
  { _id: 'obj', kind: 'objective', description: 'Chegar ao B2' },
  { _id: 'hab', kind: 'habit', description: 'Estudar vocabulário', parentItemId: 'obj' },
  { _id: 'solto', kind: 'action', description: 'Falar com nativos' },
];
const model = (found = records) => ({
  countDocuments: jest.fn().mockResolvedValue(found.length),
  find: jest.fn(() => ({ lean: jest.fn().mockResolvedValue(found) })),
});
const ctx = (draft: Record<string, unknown>) => ({ projectId: pid, input: {}, draft, feedback: [] });

function journey(options: { found?: typeof records; saved?: unknown[] } = {}) {
  const scope = {
    suggestForPackages: jest.fn().mockResolvedValue([
      { packageId: 'p1', itemId: 'hab' },
      { packageId: 'p2', itemId: null },
    ]),
    linkPackages: jest.fn(),
  };
  const validation = { fetchPackages: jest.fn().mockResolvedValue(options.saved ?? []) };
  const step = new JourneyStep(model(options.found) as never, scope as never, validation as never, []);
  return { step, scope };
}

describe('JourneyStep', () => {
  it('é pulada sem itens de jornada', async () => {
    await expect(journey({ found: [] }).step.enabled(ctx({}))).resolves.toBe(false);
    await expect(journey().step.enabled(ctx({}))).resolves.toBe(true);
  });

  it('vincula os pacotes do rascunho e aponta o que ficou solto', async () => {
    const { step, scope } = journey();
    const out = await step.run(ctx({ wbs: { nodes } }));
    expect(scope.suggestForPackages.mock.calls[0][0].map((p: { id: string }) => p.id)).toEqual([
      'p1',
      'p2',
    ]);
    expect(out.links).toEqual([
      expect.objectContaining({ packagePath: 'Base > Pinyin', itemId: 'hab' }),
    ]);
    expect(out.orphans).toEqual(['Radicais']);
    // o objetivo herda o pacote do hábito filho
    expect(out.uncovered).toEqual(['Falar com nativos']);
    expect(step.verify(out)).toHaveLength(2);
    expect(scope.linkPackages).not.toHaveBeenCalled();
  });

  it('na aprovação grava com o id real do pacote salvo, pelo caminho ou pelo nome', async () => {
    const saved = wbsPackages([
      { id: 'n1', name: 'Fundamentos' },
      { id: 'n2', name: 'Pinyin', parentId: 'n1' },
    ]);
    const { step, scope } = journey({ saved });
    const link = (packagePath: string, packageName: string) => ({
      packagePath,
      packageName,
      itemId: 'hab',
    });
    await step.apply(
      ctx({ journey: { links: [link('Base > Pinyin', 'Pinyin'), link('Base > Sumiu', 'Sumiu')] } }),
    );
    expect(scope.linkPackages).toHaveBeenCalledWith(pid, [{ packageId: 'n2', itemId: 'hab' }]);
  });

  it('o caminho do rascunho é igual ao do pacote salvo', () => {
    const saved = wbsPackages([
      { id: 'a', name: 'Base' },
      { id: 'b', name: 'Pinyin', parentId: 'a' },
    ]);
    expect(draftPackages(nodes)[0].path).toBe(saved[0].path);
  });
});

describe('BalanceStep', () => {
  it('avisa sobre hábito que só começa muitas ondas depois', async () => {
    const wbs = [
      { name: 'Longo', estimatedHours: 200 },
      { name: 'Depois', estimatedHours: 10 },
    ] as never[];
    const waves = previewWaves(wbs, {
      startDate: new Date('2027-01-04T12:00:00Z'),
      dailyCapacityHours: 6,
      waveTargetHours: 20,
    });
    // força o pacote do hábito para a última onda
    waves.waves.forEach((w, i) => {
      w.slices = [{ wbsNodeId: i === waves.waves.length - 1 ? 'Depois' : 'Longo', hours: 20 }];
    });
    const step = new BalanceStep(model() as never, []);
    const draft = {
      wbs: { nodes: wbs },
      waves,
      journey: { links: [{ packagePath: 'Depois', packageName: 'Depois', itemId: 'hab' }] },
    };
    expect(step.enabled(ctx(draft))).toBe(true);
    const out = await step.run(ctx(draft));
    expect(out.alerts[0]).toContain('Estudar vocabulário');
    expect(step.enabled(ctx({ waves }))).toBe(false);
  });
});

describe('insertAgentStep', () => {
  it('encaixa depois da etapa pedida, uma vez só', () => {
    const step = (id: string) => ({ id, run: jest.fn() }) as AgentStep;
    const steps = [step('smart'), step('wbs'), step('waves')];
    insertAgentStep(steps, step('journey'), 'wbs');
    insertAgentStep(steps, step('journey'), 'wbs');
    insertAgentStep(steps, step('balance'), 'waves');
    expect(steps.map((s) => s.id)).toEqual(['smart', 'wbs', 'journey', 'waves', 'balance']);
  });
});
