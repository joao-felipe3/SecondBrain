import { BadRequestException } from '@nestjs/common';
import { CalibrationStep } from '../../../../src/projects/agent/steps/calibration.step';
import { RisksStep } from '../../../../src/projects/agent/steps/risks.step';
import {
  isSameRisk,
  riskContextBlock,
  riskSeverity,
} from '../../../../src/projects/services/execution/utils/risk-context.util';
import { SmartStep } from '../../../../src/projects/agent/steps/smart.step';

const pid = '6b15fcc58ab09ab00647b03b';
const smart = {
  summary: 'Passar na prova de IA',
  deadline: '2027-03-01T12:00:00.000Z',
  weeklyHours: 10,
};
const wbs = {
  nodes: [
    {
      name: 'Fundamentos',
      children: [
        { name: 'Busca', estimatedHours: 40 },
        { name: 'Lógica', estimatedHours: 30 },
      ],
    },
  ],
  budgetValidation: { totalLeafHours: 70 },
};
const waves = { waves: [{}, {}, {}], totalHours: 70, adjustedDeadline: null };

describe('riskSeverity', () => {
  it('usa a mesma conta do cadastro de riscos', () => {
    expect(riskSeverity(30, 3)).toBe('baixa');
    expect(riskSeverity(60, 4)).toBe('média');
    expect(riskSeverity(80, 5)).toBe('alta');
  });
});

describe('RisksStep', () => {
  const make = (proposed: unknown[] = []) => {
    const projects = {
      findOne: jest.fn().mockResolvedValue({ name: 'Prova de IA', description: 'Estudar' }),
    };
    const risks = {
      getRisksByProject: jest.fn().mockResolvedValue([]),
      proposeRisks: jest.fn().mockResolvedValue(proposed),
    };
    const research = { contextFor: jest.fn().mockResolvedValue({ text: 'PESQUISA' }) };
    return {
      step: new RisksStep(projects as never, risks as never, research as never),
      risks,
      research,
    };
  };
  const ctx = (input: Record<string, unknown> = {}) => ({
    projectId: pid,
    input,
    draft: { smart, wbs, waves },
    feedback: [],
  });

  it('descreve o projeto pelo rascunho (SMART, pacotes e ondas), não pelo que está salvo', async () => {
    const { step, risks } = make();
    await step.run(ctx());
    const [text, premortem] = risks.proposeRisks.mock.calls[0];
    expect(text).toContain('Projeto: Prova de IA');
    expect(text).toContain('Objetivo SMART: Passar na prova de IA');
    expect(text).toContain('3 ondas');
    expect(text).toContain('Busca');
    expect(premortem).toBeUndefined();
  });

  it('só usa a pesquisa de pré-mortem guardada quando o usuário pediu', async () => {
    const { step, risks, research } = make();
    await step.run(ctx({ useResearch: true }));
    expect(research.contextFor).toHaveBeenCalledWith(pid, 'premortem');
    expect(risks.proposeRisks.mock.calls[0][1]).toBe('PESQUISA');
  });

  it('calcula a gravidade e só os riscos altos viram nota', async () => {
    const { step } = make([
      { description: ' Perder o ritmo ', probability: 80, impact: 5 },
      { description: 'Material ruim', probability: 30, impact: 2 },
    ]);
    const out = await step.run(ctx());
    expect(out.risks.map((r) => [r.description, r.severity])).toEqual([
      ['Perder o ritmo', 'alta'],
      ['Material ruim', 'baixa'],
    ]);
    expect(step.verify(out)).toEqual(['Risco alto: Perder o ritmo']);
    expect(step.advisory).toBe(true);
  });

  it('sem SMART ou WBS no rascunho recusa', async () => {
    const { step } = make();
    await expect(
      step.run({ projectId: pid, input: {}, draft: {}, feedback: [] }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('CalibrationStep', () => {
  const result = {
    method: 'texto',
    sources: [],
    cached: false,
    estimate: { optimisticHours: 120, likelyHours: 200, pessimisticHours: 320, basis: 'x' },
    plannedHours: 70,
    verdict: 'below' as const,
    expectedHours: 207,
    deviationHours: 33,
    gapHours: 137,
  };

  it('só roda quando o usuário pediu a calibração', () => {
    const step = new CalibrationStep({} as never);
    expect(step.enabled({ projectId: pid, input: {}, draft: {}, feedback: [] })).toBe(false);
    expect(step.enabled({ projectId: pid, input: { calibrate: true }, draft: {}, feedback: [] })).toBe(
      true,
    );
  });

  it('calibra as horas da WBS do rascunho, sem ler a WBS salva', async () => {
    const calibration = { calibrate: jest.fn().mockResolvedValue(result) };
    const step = new CalibrationStep(calibration as never);
    await step.run({ projectId: pid, input: { calibrate: true }, draft: { smart, wbs }, feedback: [] });
    expect(calibration.calibrate).toHaveBeenCalledWith(pid, {
      plannedHours: 70,
      objective: 'Passar na prova de IA',
    });
  });

  it('a nota diz a faixa real e onde o plano cai', () => {
    const [note] = new CalibrationStep({} as never).verify(result);
    expect(note).toContain('120h a 320h');
    expect(note).toContain('70h');
    expect(note).toContain('otimista demais');
  });

  it('sem horas da WBS recusa', async () => {
    const step = new CalibrationStep({ calibrate: jest.fn() } as never);
    await expect(
      step.run({ projectId: pid, input: {}, draft: {}, feedback: [] }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('prazo vindo do banco (Date)', () => {
  const block = (deadline: string | Date) =>
    riskContextBlock({
      name: 'P',
      smart: { deadline },
      waves: { total: 0, current: null },
      packages: [],
    });

  it('o contexto dos riscos aceita Date ou texto ISO', () => {
    const iso = '2030-07-31T12:00:00.000Z';
    expect(block(new Date(iso))).toContain('Prazo: 2030-07-31');
    expect(block(iso)).toContain('Prazo: 2030-07-31');
    expect(block('sem data')).not.toContain('Prazo:');
  });

  it('o SMART reaproveitado entra no rascunho com o prazo em texto ISO', async () => {
    const saved = { summary: 'x', weeklyHours: 8, deadline: new Date('2030-07-31T12:00:00.000Z') };
    const projects = { findOne: jest.fn().mockResolvedValue({ smartObjective: saved }) };
    const step = new SmartStep(projects as never, {} as never);
    const output = await step.run({ projectId: 'p1', input: {}, draft: {}, feedback: [] });
    expect(output.deadline).toBe('2030-07-31T12:00:00.000Z');
  });
});

describe('riscos já registrados', () => {
  const registered =
    'Perda de motivação e quebra da rotina de 8 horas semanais pela complexidade dos caracteres';

  it('reconhece o mesmo risco com detalhes a mais e separa riscos diferentes', () => {
    expect(isSameRisk(registered, `${registered} chineses no HSK 3`)).toBe(true);
    expect(isSameRisk(registered, 'Estagnação na escuta por focar só em vocabulário visual')).toBe(
      false,
    );
  });

  it('a etapa avisa o modelo, descarta repetições e lista o que já existe', async () => {
    const risks = {
      getRisksByProject: jest
        .fn()
        .mockResolvedValue([{ description: registered, severity: 'alta', status: 'identificado' }]),
      proposeRisks: jest.fn().mockResolvedValue([
        { description: `${registered} chineses`, probability: 70, impact: 5 },
        { description: 'Material de áudio desatualizado', probability: 30, impact: 2 },
        { description: 'Material de áudio muito desatualizado', probability: 30, impact: 2 },
      ]),
    };
    const projects = { findOne: jest.fn().mockResolvedValue({ name: 'Chinês' }) };
    const step = new RisksStep(projects as never, risks as never, {} as never);
    const out = await step.run({
      projectId: 'p1',
      input: {},
      draft: { smart: { summary: 'x' }, wbs: { nodes: [{ name: 'A', estimatedHours: 40 }] } },
      feedback: [],
    });
    expect(risks.proposeRisks.mock.calls[0][0]).toContain('RISCOS JÁ REGISTRADOS');
    expect(out.risks.map((r) => r.description)).toEqual(['Material de áudio desatualizado']);
    expect(out.repeated).toBe(2);
    expect(out.existing).toHaveLength(1);
  });
});
