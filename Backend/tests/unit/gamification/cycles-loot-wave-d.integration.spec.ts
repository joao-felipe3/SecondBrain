import 'reflect-metadata';
import { Types } from 'mongoose';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { startGameHarness, type GameHarness } from './helpers/game-harness';
import { DEFAULT_GAME_USER_ID } from '@src/gamification/services/character.service';
import { TaskCompletedEvent } from '@src/tasks/events/task.events';
import { cleanSteps, cleanTags } from '@src/gamification/services/loot.service';
import { buildLegacyReport } from '@src/gamification/rules/legacy-report.util';
import { CloseCycleDto, CreateLootDto } from '@src/gamification/dto/cycle-loot.dto';

jest.setTimeout(90_000);

const U = DEFAULT_GAME_USER_ID;
const NOW = new Date('2026-12-09T15:00:00.000Z');
let h: GameHarness;

beforeAll(async () => {
  h = await startGameHarness();
});
afterAll(async () => {
  await h.stop();
});
beforeEach(async () => {
  await h.reset();
});

const project = (name = 'Aprender chinês') =>
  h.projectModel.create({
    name,
    description: 'x',
    color: '#8b4513',
    startDate: new Date('2026-10-01'),
    deadline: new Date('2027-01-01'),
    plannedHours: 40,
    shortTermGoal: 'a',
    midTermGoal: 'b',
    longTermGoal: 'c',
    status: 'in-progress',
    experience: 0,
    reward: 0,
  });

const task = (projectId: string, over: Record<string, unknown> = {}) =>
  h.taskModel.create({ name: 'Tarefa', pomodorosPlanned: 1, project: projectId, ...over });

describe('legacy report by rules (item 14)', () => {
  it('should tell what was done, what stayed open, the focus and the XP, plus what the user wrote', () => {
    const report = buildLegacyReport({
      projectName: 'Chinês',
      tasks: [
        { name: 'Tons', isConcluded: true, waveId: 'w1', statusUpdatedAt: '2026-11-01' },
        { name: 'Radicais', isConcluded: true, waveId: 'w1', statusUpdatedAt: '2026-11-20' },
        { name: 'HSK 1', isConcluded: false, waveId: 'w2' },
      ],
      focusSeconds: 5400,
      focusSessions: 3,
      xpEarned: 120,
      causes: '  Falta de tempo  ',
      learnings: 'Começar menor',
    });
    expect(report).toMatchObject({
      projectName: 'Chinês',
      tasksTotal: 3,
      tasksDone: 2,
      tasksOpen: 1,
      doneSample: ['Radicais', 'Tons'],
      focusMinutes: 90,
      wavesTouched: 2,
      xpEarned: 120,
      causes: 'Falta de tempo',
      learnings: 'Começar menor',
      decisions: '',
    });
    expect(report.summary).toEqual([
      '2 de 3 tarefas concluídas.',
      '1 ficou em aberto.',
      '1 h 30 min de foco em 3 sessões.',
      '2 ondas trabalhadas.',
      '120 XP ganhos com ele: nada disso se perde.',
    ]);
  });

  it('should handle an empty project and say when the XP leaves', () => {
    const report = buildLegacyReport({
      projectName: 'Vazio',
      tasks: [],
      focusSeconds: 0,
      focusSessions: 0,
      xpEarned: 0,
    });
    expect(report.summary).toEqual(['O projeto não chegou a ter tarefas.']);
    const reset = buildLegacyReport({
      projectName: 'P',
      tasks: [{ isConcluded: true }],
      focusSeconds: 600,
      focusSessions: 1,
      xpEarned: 30,
      keepProgress: false,
    });
    expect(reset.summary).toContain('30 XP ganhos com ele saem do total, como você escolheu.');
    expect(reset.summary).toContain('10 min de foco em 1 sessão.');
  });
});

describe('cycles (items 13 and 15)', () => {
  it('should close a project cycle with a legacy report, keeping the XP by default, and archive the project', async () => {
    const p = await project();
    const done = await task(String(p._id), { isConcluded: true, status: 'done', difficult: 3 });
    await task(String(p._id));
    await h.listener.onTaskCompleted(new TaskCompletedEvent(done, String(p._id), 0, NOW));
    await h.sessionModel.create({
      userId: U,
      taskId: String(done._id),
      kind: 'focus',
      plannedSeconds: 1500,
      actualSeconds: 1500,
      completed: true,
      startedAt: NOW,
      endedAt: NOW,
    });
    const xpBefore = (await h.ledger.getState(U)).xp;

    const cycle = await h.cycles.close(U, String(p._id), { causes: 'Escopo grande' }, NOW);
    expect(cycle).toMatchObject({ number: 1, status: 'closed', keepProgress: true });
    expect(cycle.legacy).toMatchObject({
      projectName: 'Aprender chinês',
      tasksDone: 1,
      tasksOpen: 1,
      focusMinutes: 25,
      causes: 'Escopo grande',
    });
    expect(cycle.legacy.xpEarned).toBeGreaterThan(0);
    expect((await h.ledger.getState(U)).xp).toBe(xpBefore);
    const stored = (await h.projectModel.findById(p._id).lean()) as any;
    expect(stored?.status).toBe('archived');
    expect(stored?.archivedByCycle).toEqual({
      cycleId: String(cycle._id),
      previousStatus: 'in-progress',
    });
    // as tarefas não mudam: o mural é que esconde as abertas de projeto arquivado
    expect(await h.taskModel.countDocuments({ project: p._id, isConcluded: false })).toBe(1);
  });

  it('should archive on close and give the previous status back on reopen (P-05)', async () => {
    const p = await project();
    await h.projectModel.updateOne({ _id: p._id }, { $set: { status: 'on-hold' } });
    const cycle = await h.cycles.close(U, String(p._id), {}, NOW);
    expect(h.emitter.emitAsync).toHaveBeenCalledWith(
      'cycle.closed',
      expect.objectContaining({ userId: U, projectId: String(p._id), cycleId: String(cycle._id) }),
    );
    expect(((await h.projectModel.findById(p._id).lean()) as any).status).toBe('archived');

    await h.cycles.reopen(U, String(cycle._id), NOW);
    const back = (await h.projectModel.findById(p._id).lean()) as any;
    expect(back.status).toBe('on-hold');
    expect(back.archivedByCycle).toBeUndefined();
  });

  it('should leave alone a project the user had already archived, or changed by hand after the close', async () => {
    const byHand = await project('Arquivado à mão');
    await h.projectModel.updateOne({ _id: byHand._id }, { $set: { status: 'archived' } });
    const first = await h.cycles.close(U, String(byHand._id), {}, NOW);
    await h.cycles.reopen(U, String(first._id), NOW);
    const stillArchived = (await h.projectModel.findById(byHand._id).lean()) as any;
    expect(stillArchived.status).toBe('archived'); // não foi o ciclo que arquivou
    expect(stillArchived.archivedByCycle).toBeUndefined();

    const changed = await project('Mudado depois');
    const second = await h.cycles.close(U, String(changed._id), {}, NOW);
    await h.projectModel.updateOne({ _id: changed._id }, { $set: { status: 'completed' } });
    await h.cycles.reopen(U, String(second._id), NOW);
    const kept = (await h.projectModel.findById(changed._id).lean()) as any;
    expect(kept.status).toBe('completed'); // a escolha feita à mão fica
    expect(kept.archivedByCycle).toBeUndefined();
  });

  it('should keep the cycle when archiving the project fails', async () => {
    const p = await project();
    h.emitter.emitAsync.mockRejectedValueOnce(new Error('caiu'));
    const cycle = await h.cycles.close(U, String(p._id), {}, NOW);
    expect(cycle.status).toBe('closed');
    expect(await h.cycleModel.countDocuments({ projectId: String(p._id) })).toBe(1);
  });

  it('should refuse closing twice, unknown projects and a disabled game', async () => {
    const p = await project();
    await h.cycles.close(U, String(p._id), {}, NOW);
    await expect(h.cycles.close(U, String(p._id), {}, NOW)).rejects.toThrow(
      'O ciclo deste projeto já está encerrado.',
    );
    await expect(h.cycles.close(U, String(new Types.ObjectId()), {}, NOW)).rejects.toThrow(
      NotFoundException,
    );
    await expect(h.cycles.close(U, 'x', {}, NOW)).rejects.toThrow(NotFoundException);
    const other = await project('Outro');
    h.settings.gamificationEnabled = false;
    await expect(h.cycles.close(U, String(other._id), {}, NOW)).rejects.toThrow(BadRequestException);
  });

  it('should take the project XP out when the user chooses, and give it back on reopen', async () => {
    const p = await project();
    const done = await task(String(p._id), { isConcluded: true, status: 'done', difficult: 4 });
    await h.listener.onTaskCompleted(new TaskCompletedEvent(done, String(p._id), 0, NOW));
    const xp = (await h.ledger.getState(U)).xp;

    const cycle = await h.cycles.close(U, String(p._id), { keepProgress: false }, NOW);
    expect((await h.ledger.getState(U)).xp).toBe(xp - cycle.legacy.xpEarned);

    const reopened = await h.cycles.reopen(U, String(cycle._id), NOW);
    expect(reopened.status).toBe('reopened');
    expect((await h.ledger.getState(U)).xp).toBe(xp);
    await expect(h.cycles.reopen(U, String(cycle._id), NOW)).rejects.toThrow(
      'Este ciclo já foi reaberto.',
    );

    // reaberto, dá para encerrar de novo: vira o ciclo 2
    const second = await h.cycles.close(U, String(p._id), {}, NOW);
    expect(second.number).toBe(2);
    expect((await h.cycles.list(U, String(p._id))).map((c) => c.number)).toEqual([2, 1]);
  });

  it('should count only the XP of the closed project tasks', async () => {
    const p = await project();
    const other = await project('Outro');
    const mine = await task(String(p._id), { isConcluded: true, status: 'done', difficult: 1 });
    const theirs = await task(String(other._id), { isConcluded: true, status: 'done', difficult: 5 });
    await h.listener.onTaskCompleted(new TaskCompletedEvent(mine, String(p._id), 0, NOW));
    await h.listener.onTaskCompleted(new TaskCompletedEvent(theirs, String(other._id), 0, NOW));
    const [mineEntry] = await h.ledgerModel.find({ 'source.refId': String(mine._id) }).lean();
    const cycle = await h.cycles.close(U, String(p._id), {}, NOW);
    expect(cycle.legacy.xpEarned).toBe(mineEntry.deltas.xp);
  });

  it('should not reopen a cycle of another user', async () => {
    const p = await project();
    const cycle = await h.cycles.close(U, String(p._id), {}, NOW);
    await expect(h.cycles.reopen('bia', String(cycle._id), NOW)).rejects.toThrow(NotFoundException);
    await expect(h.cycles.reopen(U, 'x', NOW)).rejects.toThrow(NotFoundException);
  });

  it('should validate the close body', async () => {
    const errorsOf = async (plain: object) =>
      (await validate(plainToInstance(CloseCycleDto, plain))).map((e) => e.property);
    expect(await errorsOf({ causes: 'x', keepProgress: false })).toEqual([]);
    expect(await errorsOf({ causes: 'x'.repeat(1001), keepProgress: 'no' })).toEqual([
      'causes',
      'keepProgress',
    ]);
  });
});

describe('loot (items 16 and 17)', () => {
  it('should clean tags and steps', () => {
    expect(cleanTags([' #Chinês ', 'chinês', '', 'estudo', 5])).toEqual(['chinês', 'estudo']);
    expect(cleanTags('x')).toEqual([]);
    expect(cleanTags(Array.from({ length: 20 }, (_, i) => `t${i}`))).toHaveLength(8);
    expect(cleanSteps([' a ', '', 'b'])).toEqual(['a', 'b']);
    expect(cleanSteps(Array.from({ length: 20 }, (_, i) => `s${i}`))).toHaveLength(10);
  });

  it('should save a loot and turn it into a task template', async () => {
    const saved = await h.loot.create(U, {
      title: 'Roteiro de revisão de tons',
      note: 'Revisar com áudio antes de dormir.',
      steps: ['Ouvir', 'Repetir', 'Gravar'],
      tags: ['Chinês', 'revisão'],
      sourceTaskId: 't1',
      sourceTaskName: 'Tons',
    });
    expect(saved).toMatchObject({ title: 'Roteiro de revisão de tons', tags: ['chinês', 'revisão'] });
    expect(saved.templateId).toBeTruthy();
    const template = await h.templateModel.findById(saved.templateId).lean();
    expect(template).toMatchObject({ name: 'Roteiro de revisão de tons', kind: 'task' });
    expect(template!.fields.checklist).toEqual(['Ouvir', 'Repetir', 'Gravar']);
  });

  it('should keep the loot even when the template cannot be created (same name)', async () => {
    await h.loot.create(U, { title: 'Pacote' });
    const second = await h.loot.create(U, { title: 'Pacote' });
    expect(second.templateId).toBeNull();
    expect(second.templateError).toMatch(/Já existe um modelo/);
    expect(await h.lootModel.countDocuments()).toBe(2);
  });

  it('should search by text and filter by tag, and list the tags', async () => {
    await h.loot.create(U, { title: 'Tons do chinês', tags: ['chinês'] });
    await h.loot.create(U, { title: 'Deploy seguro', note: 'checar backup', tags: ['devops'] });
    await h.loot.create(U, { title: 'Radicais', tags: ['chinês', 'memória'] });
    await h.loot.create('bia', { title: 'Da Bia', tags: ['chinês'] });

    expect((await h.loot.list(U, { q: 'backup' })).map((l) => l.title)).toEqual(['Deploy seguro']);
    expect((await h.loot.list(U, { tag: 'Chinês' })).map((l) => l.title).sort()).toEqual([
      'Radicais',
      'Tons do chinês',
    ]);
    expect((await h.loot.list(U, { q: '(' })).length).toBe(0);
    expect(await h.loot.tags(U)).toEqual([
      { tag: 'chinês', count: 2 },
      { tag: 'devops', count: 1 },
      { tag: 'memória', count: 1 },
    ]);
  });

  it('should refuse a blank title and delete only own loot', async () => {
    await expect(h.loot.create(U, { title: '  ' })).rejects.toThrow(BadRequestException);
    const saved = await h.loot.create(U, { title: 'Meu' });
    await expect(h.loot.remove('bia', String(saved._id))).rejects.toThrow(NotFoundException);
    await expect(h.loot.remove(U, 'x')).rejects.toThrow(NotFoundException);
    expect(await h.loot.remove(U, String(saved._id))).toEqual({ deleted: true });
  });

  it('should validate the loot body', async () => {
    const errorsOf = async (plain: object) =>
      (await validate(plainToInstance(CreateLootDto, plain))).map((e) => e.property).sort();
    expect(await errorsOf({ title: 'A', steps: ['x'], tags: ['y'] })).toEqual([]);
    expect(await errorsOf({ title: '', steps: [1], tags: 'y' })).toEqual(['steps', 'tags', 'title']);
  });
});
