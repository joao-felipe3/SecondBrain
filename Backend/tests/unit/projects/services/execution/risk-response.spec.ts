import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import {
  evaluateSignal,
  normalizeSignal,
  type SignalContext,
} from '@src/projects/services/execution/utils/risk-signal.util';
import { RiskResponseService, bucketOf } from '@src/projects/services/execution/risk-response.service';
import { PaceService } from '@src/projects/services/strategy/pace.service';
import { InMemoryProjectRepository } from '../../../helpers/repositories';

/** Repositório em memória com um projeto (o id não importa: o serviço recebe o id do teste). */
const oneProject = (id: string, fields: Record<string, unknown>) => {
  const projects = new InMemoryProjectRepository();
  projects.seed({ ...fields, id });
  return projects;
};

const DAY = 24 * 60 * 60 * 1000;
const now = new Date('2026-11-29T12:00:00Z');
const daysAgo = (n: number) => new Date(now.getTime() - n * DAY);

const ctx = (over: Partial<SignalContext> = {}): SignalContext => ({
  now,
  progress: [],
  currentWave: null,
  createdAt: daysAgo(30),
  ...over,
});

describe('risk-signal.util', () => {
  it('normaliza sinais da IA: métrica desconhecida vira pergunta manual, valores no limite', () => {
    expect(normalizeSignal(undefined)).toEqual({ metric: 'manual', threshold: 0, weeks: 2 });
    expect(normalizeSignal({ metric: 'qualquer', weeks: 99 })).toMatchObject({
      metric: 'manual',
      weeks: 12,
    });
    expect(normalizeSignal({ metric: 'weekly_hours', threshold: 500 }).threshold).toBe(80);
    expect(normalizeSignal({ metric: 'wave_delay_days' }).threshold).toBe(7);
  });

  it('horas por semana: dispara com semanas completas abaixo do mínimo', () => {
    const signal = { metric: 'weekly_hours' as const, threshold: 4, weeks: 2 };
    const low = ctx({
      progress: [
        { date: daysAgo(40), hours: 6 },
        { date: daysAgo(10), hours: 1 },
        { date: daysAgo(2), hours: 1.5 },
      ],
    });
    const r = evaluateSignal(signal, low);
    expect(r.state).toBe('triggered');
    expect(r.detail).toContain('1,5 de 4 h nos últimos 7 dias');

    // uma semana boa quebra a sequência
    const ok = ctx({
      progress: [
        { date: daysAgo(40), hours: 6 },
        { date: daysAgo(10), hours: 5 },
        { date: daysAgo(2), hours: 1 },
      ],
    });
    expect(evaluateSignal(signal, ok).state).toBe('ok');
  });

  it('horas por semana: projeto novo ou sem registro não dispara', () => {
    const signal = { metric: 'weekly_hours' as const, threshold: 4, weeks: 2 };
    expect(evaluateSignal(signal, ctx()).state).toBe('no_data');
    expect(evaluateSignal(signal, ctx({ progress: [{ date: daysAgo(3), hours: 1 }] })).state).toBe('ok');
  });

  it('semanas sem registro e atraso da onda', () => {
    const idle = { metric: 'weeks_without_session' as const, threshold: 0, weeks: 2 };
    expect(evaluateSignal(idle, ctx({ progress: [{ date: daysAgo(20), hours: 1 }] }))).toEqual({
      state: 'triggered',
      detail: 'Sem registro há 20 dias.',
    });
    const late = { metric: 'wave_delay_days' as const, threshold: 7, weeks: 2 };
    expect(evaluateSignal(late, ctx({ currentWave: { waveNumber: 2, delayDays: 10 } })).state).toBe(
      'triggered',
    );
    expect(evaluateSignal(late, ctx({ currentWave: { waveNumber: 2, delayDays: 3 } })).state).toBe('ok');
  });

  it('"já tratei" silencia o sinal automático só pelo período', () => {
    const signal = { metric: 'weeks_without_session' as const, threshold: 0, weeks: 2 };
    const progress = [{ date: daysAgo(30), hours: 1 }];
    expect(evaluateSignal(signal, ctx({ progress, handledAt: daysAgo(3) })).state).toBe('ok');
    expect(evaluateSignal(signal, ctx({ progress, handledAt: daysAgo(15) })).state).toBe('triggered');
  });

  it('manual: pergunta no período, dispara quando o usuário diz que aconteceu', () => {
    const signal = { metric: 'manual' as const, threshold: 0, weeks: 2 };
    expect(evaluateSignal(signal, ctx({ lastCheckAt: daysAgo(20) })).state).toBe('ask');
    expect(evaluateSignal(signal, ctx({ lastCheckAt: daysAgo(3) })).state).toBe('ok');
    expect(evaluateSignal(signal, ctx({ triggeredAt: daysAgo(1) })).state).toBe('triggered');
  });
});

describe('bucketOf', () => {
  const triggered = { state: 'triggered' as const, detail: '' };
  it('disparado > decidir > vigiando > arquivo', () => {
    expect(bucketOf({ status: 'mitigando', response: 'watch' }, triggered, now)).toBe('triggered');
    expect(bucketOf({ status: 'identificado' }, null, now)).toBe('decide');
    expect(bucketOf({ status: 'mitigando', response: 'watch' }, null, now)).toBe('watching');
    expect(bucketOf({ status: 'resolvido' }, triggered, now)).toBe('closed');
  });

  it('aceito fica arquivado até a data de revisão', () => {
    expect(bucketOf({ status: 'aceito', reviewAt: new Date(now.getTime() + DAY) }, null, now)).toBe(
      'closed',
    );
    expect(bucketOf({ status: 'aceito', reviewAt: daysAgo(1) }, null, now)).toBe('decide');
  });
});

describe('RiskResponseService', () => {
  const projectId = new Types.ObjectId().toHexString();
  const riskId = new Types.ObjectId().toHexString();
  const lean = (data: unknown) => ({
    lean: () => Promise.resolve(data),
    sort: () => ({ lean: () => Promise.resolve(data) }),
  });

  function setup(risk: Record<string, unknown> = {}) {
    const stored = {
      _id: riskId,
      projectId: new Types.ObjectId(projectId),
      description: 'Abandonar o estudo',
      mitigationPlan: 'Estudar 15 minutos',
      trigger: 'Duas semanas paradas',
      status: 'identificado',
      signal: { metric: 'weeks_without_session', threshold: 0, weeks: 2 },
      createdAt: daysAgo(30),
      ...risk,
    };
    const riskModel = {
      find: () => lean([stored]),
      findById: () => ({ exec: () => Promise.resolve(stored) }),
      findByIdAndUpdate: jest.fn((_id: string, change: { $set: Record<string, unknown> }) => ({
        exec: () => Promise.resolve({ ...stored, ...change.$set }),
      })),
    };
    const tasks = { createRecurringMicroTask: jest.fn().mockResolvedValue({ _id: 'hab1' }) };
    const bridge = {
      createMitigationTask: jest.fn().mockResolvedValue({ taskId: 't1', waveNumber: 1 }),
    };
    const service = new RiskResponseService(
      riskModel as any,
      oneProject(projectId, { smartObjective: { weeklyHours: 4 } }),
      { find: () => lean([{ _id: 'p1', name: 'Pinyin', estimatedHours: 10 }]) } as any,
      { find: () => lean([]) } as any,
      { find: () => lean([{ date: daysAgo(20), completedHours: 2 }]) } as any,
      tasks as any,
      bridge as any,
    );
    return { service, riskModel, tasks, bridge };
  }

  it('quadro: lê o sinal e manda o disparado para o topo, com pacotes e horas', async () => {
    const { service } = setup();
    const board = await service.board(projectId, now);
    expect(board.items[0]).toMatchObject({ bucket: 'triggered', reading: { state: 'triggered' } });
    expect(board.packages).toEqual([{ id: 'p1', name: 'Pinyin' }]);
    expect(board.weeklyHours).toBe(4);
  });

  it('vigiar: grava a resposta e o sinal, sem criar tarefa', async () => {
    const { service, riskModel, tasks, bridge } = setup();
    await service.respond(projectId, riskId, {
      response: 'watch',
      signal: { metric: 'weekly_hours', threshold: 3, weeks: 2 },
    });
    expect(riskModel.findByIdAndUpdate.mock.calls[0][1].$set).toMatchObject({
      response: 'watch',
      status: 'mitigando',
      signal: { metric: 'weekly_hours', threshold: 3, weeks: 2 },
    });
    expect(bridge.createMitigationTask).not.toHaveBeenCalled();
    expect(tasks.createRecurringMicroTask).not.toHaveBeenCalled();
  });

  it('hábito cria tarefa recorrente sem checklist por IA', async () => {
    const { service, tasks } = setup();
    const risk = await service.respond(projectId, riskId, { response: 'habit', frequency: 'daily' });
    expect(tasks.createRecurringMicroTask).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Estudar 15 minutos',
        project: projectId,
        autoGenerateChecklist: false,
        recurringRule: { frequency: 'daily', interval: 1 },
      }),
    );
    expect(risk).toMatchObject({ habitTaskId: 'hab1' });
  });

  it('fazer uma vez cria a tarefa só se ainda não existir', async () => {
    const { service, bridge } = setup();
    await service.respond(projectId, riskId, { response: 'once' });
    expect(bridge.createMitigationTask).toHaveBeenCalledTimes(1);

    const again = setup({ taskId: 'ja-existe' });
    await again.service.respond(projectId, riskId, { response: 'once' });
    expect(again.bridge.createMitigationTask).not.toHaveBeenCalled();
  });

  it('aceitar agenda a revisão', async () => {
    const { service, riskModel } = setup();
    await service.respond(projectId, riskId, { response: 'accept', reviewWeeks: 4 });
    const set = riskModel.findByIdAndUpdate.mock.calls[0][1].$set;
    expect(set.status).toBe('aceito');
    const weeks = ((set.reviewAt as Date).getTime() - Date.now()) / (7 * DAY);
    expect(Math.round(weeks)).toBe(4);
  });

  it('checagem: sim dispara; não/já tratei descansa o sinal', async () => {
    const { service, riskModel } = setup();
    await service.check(projectId, riskId, true);
    expect(riskModel.findByIdAndUpdate.mock.calls[0][1].$set).toHaveProperty('triggeredAt');
    await service.check(projectId, riskId, false);
    const set = riskModel.findByIdAndUpdate.mock.calls[1][1].$set;
    expect(set.triggeredAt).toBeNull();
    expect(set.handledAt).toBeInstanceOf(Date);
  });

  it('risco de outro projeto ou id inválido', async () => {
    const { service } = setup({ projectId: new Types.ObjectId() });
    await expect(service.respond(projectId, riskId, { response: 'watch' })).rejects.toThrow(
      NotFoundException,
    );
    await expect(service.check(projectId, 'xyz', true)).rejects.toThrow(BadRequestException);
  });
});

describe('PaceService.reviewWeeklyHours', () => {
  const projectId = new Types.ObjectId().toHexString();
  const lean = (data: unknown) => ({
    lean: () => Promise.resolve(data),
    sort: () => ({ lean: () => Promise.resolve(data) }),
  });

  function setup(smart: Record<string, unknown> | undefined) {
    const projects = oneProject(projectId, { smartObjective: smart });
    const service = new PaceService(
      projects,
      { find: () => lean([{ _id: 'p1', name: 'P', estimatedHours: 104 }]) } as any,
      { find: () => lean([]) } as any,
      { find: () => lean([]) } as any,
      { findByProjectId: jest.fn().mockResolvedValue([]) } as any,
      { getDependencies: jest.fn().mockResolvedValue([]) } as any,
    );
    return { service, projects };
  }
  const smart = { weeklyHours: 4, deadline: new Date('2027-03-01T12:00:00Z') };

  it('prévia: menos horas empurram o término e sugerem novo prazo, sem gravar', async () => {
    const { service, projects } = setup(smart);
    const update = jest.spyOn(projects, 'update');
    const r = await service.reviewWeeklyHours(projectId, { weeklyHours: 2 }, now);
    // 104h / 2h por semana = 52 semanas
    expect(r.newFinish).toContain('2027-11');
    expect(r.newDeadline).toContain('2027-11-30');
    expect(r.currentWeekly).toBe(4);
    expect(r.applied).toBe(false);
    expect(update).not.toHaveBeenCalled();
  });

  it('mais horas dentro do prazo não sugerem prazo novo', async () => {
    const { service } = setup(smart);
    const r = await service.reviewWeeklyHours(projectId, { weeklyHours: 10 }, now);
    expect(r.newDeadline).toBeNull();
  });

  it('aplicar grava as horas e, se pedido, o prazo', async () => {
    const { service, projects } = setup(smart);
    await service.reviewWeeklyHours(
      projectId,
      { weeklyHours: 2, apply: true, updateDeadline: true },
      now,
    );
    const saved = projects.get(projectId);
    expect(saved?.smartObjective?.weeklyHours).toBe(2);
    expect(saved?.smartObjective?.deadline).toBeInstanceOf(Date);
    expect(saved?.deadline).toBeInstanceOf(Date);
    expect(saved?.deadline?.getTime()).toBe(saved?.smartObjective?.deadline?.getTime());
  });

  it('sem objetivo SMART não aplica', async () => {
    const { service } = setup(undefined);
    await expect(
      service.reviewWeeklyHours(projectId, { weeklyHours: 2, apply: true }, now),
    ).rejects.toThrow(BadRequestException);
  });
});
