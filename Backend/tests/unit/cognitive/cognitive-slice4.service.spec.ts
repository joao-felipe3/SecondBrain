import { BadRequestException } from '@nestjs/common';
import { Types } from 'mongoose';
import { BrainDumpService } from '@src/cognitive/services/brain-dump.service';
import {
  FreshStartService,
  detectFreshStartMilestone,
} from '@src/cognitive/services/fresh-start.service';
import { WoopService } from '@src/cognitive/services/woop.service';

const PROJECT_ID = '507f1f77bcf86cd799439099';

describe('Fase 12 Fatia 4 — Serviços Cognitivos (Unitário)', () => {
  describe('BrainDumpService', () => {
    function makeDumpHarness() {
      const items = new Map<string, any>();
      let seq = 1;
      const dumpModel: any = {
        create: jest.fn(async (doc: any) => {
          const _id = `bd-${seq++}`;
          const stored = { _id, ...doc };
          items.set(_id, stored);
          return { toObject: () => stored };
        }),
        find: jest.fn(() => ({
          sort: () => ({ limit: () => ({ lean: () => ({ exec: async () => [...items.values()] }) }) }),
        })),
        countDocuments: jest.fn(async () => items.size),
        findOne: jest.fn(({ _id }: any) => ({
          lean: () => ({ exec: async () => items.get(_id) ?? null }),
        })),
        findOneAndUpdate: jest.fn(({ _id }: any, update: any) => {
          const cur = items.get(_id);
          const next = cur ? { ...cur, ...update.$set } : null;
          if (next) items.set(_id, next);
          return { lean: () => ({ exec: async () => next }) };
        }),
        deleteOne: jest.fn(({ _id }: any) => ({
          exec: async () => ({ deletedCount: items.delete(_id) ? 1 : 0 }),
        })),
      };
      const tasks: any = {
        create: jest.fn(async (draft: any) => ({ _id: 'task-99', id: 'task-99', ...draft })),
      };
      const notes: any = { addFromDump: jest.fn(async () => 'note-77') };
      const projects: any = {
        findOrCreate: jest.fn(async () => ({ id: 'cotidiano' })),
        exists: jest.fn(async (id: string) => id === PROJECT_ID),
      };
      const events: any = { publish: jest.fn() };
      const service = new BrainDumpService(dumpModel, tasks, notes, projects, events);
      return { service, tasks, notes, projects, events };
    }

    it('a primeira linha vira o nome da tarefa, e o texto inteiro fica na descrição', async () => {
      const { service, tasks } = makeDumpHarness();
      const shared = 'Um artigo\nhttps://exemplo.com/a';
      const long = 'a'.repeat(1500);
      const ids = [];
      for (const text of [shared, long, 'Comprar pilhas']) {
        ids.push(String((await service.create('u1', { text }))._id));
      }
      // o dublê do banco usa ids curtos, que o serviço recusa
      jest.spyOn(Types.ObjectId, 'isValid').mockReturnValue(true);
      for (const id of ids) await service.convert('u1', id, { target: 'task' });
      jest.restoreAllMocks();
      const made = tasks.create.mock.calls.map(([draft]: [any]) => [draft.name, draft.description]);
      expect(made).toEqual([
        ['Um artigo', shared],
        ['a'.repeat(140), long],
        ['Comprar pilhas', undefined],
      ]);
    });

    it('recusa captura vazia e converte para tarefa, nota e parking-lot', async () => {
      const { service, tasks, notes, projects } = makeDumpHarness();
      await expect(service.create('u1', { text: '   ' })).rejects.toThrow(BadRequestException);

      const validId = '507f1f77bcf86cd799439011';
      const validId2 = '507f1f77bcf86cd799439012';
      const validId3 = '507f1f77bcf86cd799439013';

      // Ajusta ids válidos do ObjectId para convert()
      const c1 = await service.create('u1', { text: 'Revisar PR de autenticação' });
      (c1 as any)._id = validId;
      (service as any).dumpModel.findOne = jest.fn(({ _id }: any) => ({
        lean: () => ({
          exec: async () => ({
            _id,
            userId: 'u1',
            text: 'Revisar PR de autenticação',
            status: 'inbox',
          }),
        }),
      }));
      const resTask = await service.convert('u1', validId, { target: 'task' });
      expect(resTask.createdId).toBe('task-99');
      expect(tasks.create).toHaveBeenCalledTimes(1);
      // sem projeto pedido, a tarefa vai para o Cotidiano; com projeto, para ele
      expect(tasks.create.mock.calls[0][0].project).toBe('cotidiano');
      const deadline = '2027-01-10T15:00:00.000Z';
      await service.convert('u1', validId, { target: 'task', projectId: PROJECT_ID, deadline });
      expect(tasks.create.mock.calls[1][0]).toMatchObject({
        project: PROJECT_ID,
        deadline: new Date(deadline),
      });
      for (const projectId of ['507f1f77bcf86cd799439098', 'não é um id']) {
        await expect(service.convert('u1', validId, { target: 'task', projectId })).rejects.toThrow(
          'Este projeto não existe mais',
        );
      }
      expect(tasks.create).toHaveBeenCalledTimes(2);
      expect(projects.findOrCreate).toHaveBeenCalledTimes(1);
      await service.convert('u1', validId, { target: 'task', deadline: null });
      expect(tasks.create.mock.calls[2][0].deadline).toBeNull();

      const resNote = await service.convert('u1', validId2, { target: 'note' });
      expect(resNote.createdId).toBe('note-77');
      expect(notes.addFromDump).toHaveBeenCalledWith('u1', {
        id: validId2,
        text: 'Revisar PR de autenticação',
        projectId: null,
      });

      const resPark = await service.convert('u1', validId3, { target: 'parking-lot' });
      expect(resPark.target).toBe('parking-lot');
    });
  });

  describe('WoopService', () => {
    function makeWoopHarness(geminiResp?: string | Error, maxPerDay = 20) {
      let savedDoc: any = null;
      const woopModel: any = {
        countDocuments: jest.fn(async () => 0),
        findOne: jest.fn(() => ({
          lean: () => ({ exec: async () => savedDoc }),
        })),
        findOneAndUpdate: jest.fn((_filter: any, update: any) => {
          savedDoc = { _id: '507f1f77bcf86cd799439021', ...update.$setOnInsert, ...update.$set };
          return { lean: () => ({ exec: async () => savedDoc }) };
        }),
      };
      const settingsService: any = {
        getSettings: jest.fn(async () => ({ rpgAiMaxPerDay: maxPerDay })),
      };
      const tasks: any = {
        findById: jest.fn(async () => ({ _id: 't1', name: 'Escrever capítulo', description: 'Cap 2' })),
      };
      const projects: any = {
        findById: jest.fn(async () => null),
      };
      const ifThenRules: any = {
        create: jest.fn(async (_u: string, dto: any) => ({ _id: 'rule-1', ...dto })),
      };
      const gemini: any = geminiResp
        ? {
            generateContent: jest.fn(async () => {
              if (geminiResp instanceof Error) throw geminiResp;
              return geminiResp;
            }),
          }
        : undefined;

      const service = new WoopService(woopModel, settingsService, tasks, projects, ifThenRules, gemini);
      return { service, ifThenRules, gemini };
    }

    it('gera WOOP validado via mock de IA e cria regra Se-Então no Sentinel', async () => {
      const validJson = JSON.stringify({
        wish: 'Finalizar capítulo 2',
        outcome: 'Ter o rascunho revisado sem pressa',
        obstacle: 'Abrir redes sociais ao travar',
        planIf: 'eu sentir vontade de abrir redes sociais ao travar',
        planThen: 'escrever apenas 3 tópicos por 5 minutos',
      });
      const { service, ifThenRules, gemini } = makeWoopHarness(validJson);

      const plan = await service.generatePlan('u1', { taskId: 't1' });
      expect(gemini.generateContent).toHaveBeenCalledTimes(1);
      expect(plan?.generationSource).toBe('ai');
      expect(plan?.wish).toBe('Finalizar capítulo 2');

      const { rule, plan: updated } = await service.materializeIfThenRule('u1', String(plan?._id));
      expect(ifThenRules.create).toHaveBeenCalledWith(
        'u1',
        expect.objectContaining({
          trigger: { type: 'distraction-streak', minStreak: 2 },
        }),
      );
      expect(updated?.linkedRuleId).toBe(String(rule._id));
    });

    it('cai no fallback determinístico local quando IA falha ou cota é 0', async () => {
      const { service } = makeWoopHarness(new Error('Gemini offline'));
      const plan = await service.generatePlan('u1', { targetName: 'Estudar Kanji' });
      expect(plan?.generationSource).toBe('local');
      expect(plan?.wish).toContain('Estudar Kanji');
    });
  });

  describe('FreshStartService', () => {
    it('detecta segunda-feira, 1º do mês e pós-feriado corretamente', () => {
      expect(detectFreshStartMilestone('2026-12-01')?.type).toBe('month-start');
      expect(detectFreshStartMilestone('2026-12-26')?.type).toBe('post-holiday');
      expect(detectFreshStartMilestone('2026-12-21')?.type).toBe('monday');
      expect(detectFreshStartMilestone('2026-12-17')).toBeNull();
    });

    it('aplica arquivamento, limite de 3 focos e loop gentil sem punição', async () => {
      const logModel: any = {
        findOne: jest.fn(() => ({ lean: () => ({ exec: async () => null }) })),
        findOneAndUpdate: jest.fn((_f: any, u: any) => ({
          lean: () => ({ exec: async () => ({ ...u.$setOnInsert, ...u.$set }) }),
        })),
      };
      const tasks: any = {
        find: jest.fn(async () => [
          { _id: 't1', id: 't1', userId: 'u1', name: 'Antiga', late: true, postponeCount: 3 },
          { _id: 't2', id: 't2', userId: 'u1', name: 'Foco 1', status: 'todo', priority: 2 },
        ]),
        updateMany: jest.fn(async () => 1),
        updateEach: jest.fn(async () => 1),
      };
      const settingsService: any = {
        getSettings: jest.fn(async () => ({ enabledModules: { freshStart: true } })),
      };
      const consistencyService: any = {
        startSmallWins: jest.fn(async () => undefined),
      };

      const service = new FreshStartService(logModel, tasks, settingsService, consistencyService);

      await expect(service.apply('u1', { focusTaskIds: ['a', 'b', 'c', 'd'] })).rejects.toThrow(
        BadRequestException,
      );

      const applied = await service.apply('u1', {
        archiveTaskIds: ['t1'],
        focusTaskIds: ['t2'],
        enableGentleLoop: true,
      });
      expect(applied.archivedCount).toBe(1);
      expect(applied.focusCount).toBe(1);
      expect(tasks.updateMany).toHaveBeenCalledWith(
        { ids: ['t1'] },
        expect.objectContaining({ shelf: 'archived', late: false }),
      );
      expect(consistencyService.startSmallWins).toHaveBeenCalledWith('u1', 48, expect.any(Date));
    });
  });
});
