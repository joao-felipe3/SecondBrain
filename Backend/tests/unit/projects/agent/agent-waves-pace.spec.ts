import { BadRequestException } from '@nestjs/common';
import { PaceStep } from '../../../../src/projects/agent/steps/pace.step';
import { WavesStep } from '../../../../src/projects/agent/steps/waves.step';
import { previewWaves } from '../../../../src/projects/services/strategy/utils/wave-preview.util';

const pid = '6b15fcc58ab09ab00647b03b';
const day = 24 * 60 * 60 * 1000;
const tree = [
  {
    name: 'Fundamentos',
    level: 1,
    estimatedHours: 70,
    children: [
      { name: 'Busca', level: 2, estimatedHours: 40 },
      { name: 'Lógica', level: 2, estimatedHours: 30 },
    ],
  },
  {
    name: 'Aprendizado',
    level: 1,
    estimatedHours: 30,
    children: [{ name: 'Redes', level: 2, estimatedHours: 30 }],
  },
] as never;
const options = {
  startDate: new Date('2026-12-08T12:00:00Z'),
  dailyCapacityHours: 6,
  waveTargetHours: 30,
};

describe('previewWaves', () => {
  it('fatia e agenda sem ler nem gravar: as horas das ondas fecham com as da WBS', () => {
    const preview = previewWaves(tree, { ...options, deadline: new Date('2027-06-01') });
    expect(preview.totalHours).toBe(100);
    expect(preview.waves.length).toBeGreaterThan(1);
    expect(preview.waves.reduce((sum, w) => sum + w.hours, 0)).toBe(100);
    expect(preview.waves.map((w) => w.waveNumber)).toEqual(preview.waves.map((_, i) => i + 1));
    expect(preview.adjustedDeadline).toBeNull();
    // datas em sequência, sem buraco
    for (let i = 1; i < preview.waves.length; i++) {
      expect(preview.waves[i].startDate).toBe(preview.waves[i - 1].endDate);
    }
  });

  it('quando o prazo não comporta as horas, devolve o prazo que a capacidade exige', () => {
    const preview = previewWaves(tree, {
      ...options,
      deadline: new Date(options.startDate.getTime() + 5 * day),
    });
    expect(preview.adjustedDeadline).not.toBeNull();
  });

  it('não mexe na árvore recebida e uma WBS sem horas não gera ondas', () => {
    const copy = JSON.stringify(tree);
    previewWaves(tree, options);
    expect(JSON.stringify(tree)).toBe(copy);
    expect(previewWaves([{ name: 'A', level: 1, estimatedHours: 0 }] as never, options)).toEqual({
      waves: [],
      totalHours: 0,
      adjustedDeadline: null,
    });
  });
});

describe('WavesStep', () => {
  const wbs = { nodes: tree };
  const smart = { deadline: '2027-06-01T12:00:00.000Z', weeklyHours: 10 };

  it('gera a prévia a partir da WBS do rascunho e não repete (conta determinística)', async () => {
    const step = new WavesStep();
    expect(step.retryable).toBe(false);
    const out = await step.run({ projectId: pid, input: {}, draft: { wbs, smart }, feedback: [] });
    expect(out.waves.length).toBeGreaterThan(0);
    expect(step.verify(out)).toEqual([]);
  });

  it('sem WBS no rascunho recusa; sem ondas ou com prazo estourado reprova com a causa', async () => {
    const step = new WavesStep();
    await expect(
      step.run({ projectId: pid, input: {}, draft: {}, feedback: [] }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(step.verify({ waves: [], totalHours: 0, adjustedDeadline: null })).toHaveLength(1);
    const late = step.verify({
      waves: [{}],
      totalHours: 100,
      adjustedDeadline: '2027-09-01T12:00:00.000Z',
    });
    expect(late[0]).toContain('100h');
    expect(late[0]).toContain('prazo');
  });
});

describe('PaceStep', () => {
  const wbs = (hours: number) => ({ budgetValidation: { totalLeafHours: hours } });
  const run = (hours: number, smart: Record<string, unknown>) =>
    new PaceStep().run({ projectId: pid, input: {}, draft: { wbs: wbs(hours), smart }, feedback: [] });
  const farDeadline = new Date(Date.now() + 52 * 7 * day).toISOString();

  it('cabe no prazo com as horas por semana do SMART', async () => {
    const out = await run(100, { weeklyHours: 10, deadline: farDeadline });
    expect(out).toMatchObject({ feasible: true, requiredWeeks: 10, totalHours: 100 });
    expect(new PaceStep().verify(out)).toEqual([]);
  });

  it('não cabe: diz as horas que cabem, as por semana que faltam e o prazo realista', async () => {
    const near = new Date(Date.now() + 4 * 7 * day).toISOString();
    const out = await run(200, { weeklyHours: 5, deadline: near });
    expect(out.feasible).toBe(false);
    const [message] = new PaceStep().verify(out);
    expect(message).toContain('5h por semana');
    expect(message).toContain('200h');
    expect(message).toContain(`${out.requiredWeeklyHours}h por semana`);
  });

  it('sem prazo informado a conta é só quantas semanas as horas pedem', async () => {
    const out = await run(60, { weeklyHours: 10 });
    expect(out).toMatchObject({ feasible: true, requiredWeeks: 6, deadline: null });
  });

  it('sem horas da WBS ou sem horas por semana recusa', async () => {
    await expect(run(0, { weeklyHours: 10 })).rejects.toBeInstanceOf(BadRequestException);
    await expect(run(100, {})).rejects.toBeInstanceOf(BadRequestException);
  });
});
