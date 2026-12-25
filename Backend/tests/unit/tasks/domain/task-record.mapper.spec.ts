import { Types, model } from 'mongoose';
import { TaskSchema } from '@src/tasks/schemas/task.schema';
import {
  TASK_FIELDS,
  toTaskClassification,
  toTaskCore,
  toTaskInsert,
  toTaskPlanning,
  toTaskRecord,
  toTaskTraceability,
  toTaskUpdate,
} from '@src/tasks/domain/task-record.mapper';

const oid = () => new Types.ObjectId();

describe('mapeador de tarefa (Fase 7, itens 4 e 5)', () => {
  describe('documento antigo', () => {
    // Como as tarefas gravadas antes da Fase 7: ObjectIds, campos de recompensa (P-06), `__v`, campos faltando
    const projectId = oid();
    const old = {
      _id: oid(),
      __v: 3,
      name: 'Ler capítulo 2',
      deadline: new Date('2025-03-01T12:00:00Z'),
      project: projectId,
      experience: 40,
      prize: 15,
      checklist: ['Abrir o livro', { item: 'Ler', completed: 1 }],
      themeTag: 'leitura',
      campoQueSumiu: 'x',
    };

    it('ids viram texto e o que falta recebe o padrão do schema', () => {
      const record = toTaskRecord(old);

      expect(record).toMatchObject({
        id: old._id.toHexString(),
        _id: old._id.toHexString(),
        project: projectId.toHexString(),
        userId: 'default-user',
        status: 'todo',
        kanbanOrder: 0,
        isConcluded: false,
        late: false,
        recurrency: 'no-recurrence',
        isRecurringInstance: false,
        recurringState: 'pending',
        pomodorosPlanned: 0,
        pomodorosDid: 0,
      });
    });

    it('não leva recompensa, versão nem campo desconhecido', () => {
      const record = toTaskRecord(old) as unknown as Record<string, unknown>;

      for (const key of ['experience', 'prize', '__v', 'campoQueSumiu'])
        expect(record).not.toHaveProperty(key);
    });

    it('normaliza o checklist misto e a etiqueta solta', () => {
      const record = toTaskRecord(old);

      expect(record.checklist).toEqual(['Abrir o livro', { item: 'Ler', completed: true, order: 0 }]);
      expect(record.themeTag).toEqual(['leitura']);
    });

    it('o passo marcado traz a hora; o desmarcado e o antigo, não', () => {
      const at = '2026-12-25T14:30:00.000Z';
      const { checklist } = toTaskRecord({
        ...old,
        checklist: [
          { item: 'a', completed: true, completedAt: at },
          { item: 'b', completed: false, completedAt: at },
          { item: 'c', completed: true },
        ],
      });

      expect(checklist).toEqual([
        { item: 'a', completed: true, order: 0, completedAt: new Date(at) },
        { item: 'b', completed: false, order: 0 },
        { item: 'c', completed: true, order: 0 },
      ]);
      expect(checklist?.[2]).not.toHaveProperty('completedAt');
    });

    it('situação desconhecida vira "todo"', () => {
      expect(toTaskRecord({ ...old, status: 'completed', recurringState: '???' })).toMatchObject({
        status: 'todo',
        recurringState: 'pending',
      });
    });

    it('campo ausente fica ausente (não vira undefined explícito)', () => {
      const record = toTaskRecord(old);
      expect(Object.keys(record)).not.toContain('description');
      expect(Object.keys(record)).not.toContain('recurringRule');
    });
  });

  describe('documento novo', () => {
    it('documento hidratado do Mongoose sai igual ao `lean()`, e sem nada do Mongoose', () => {
      const TaskModel = model('TaskMapperSpec', TaskSchema);
      const doc = new TaskModel({
        name: 'Revisar',
        deadline: new Date('2026-12-10T12:00:00Z'),
        pomodorosPlanned: 2,
        recurringRule: { frequency: 'weekly', interval: 1, daysOfWeek: [1, 3] },
        requirementIds: ['r1'],
        parentWbsNodeId: 'pkg',
      });

      const fromDoc = toTaskRecord(doc);
      const fromLean = toTaskRecord(doc.toObject());

      expect(fromDoc).toEqual(fromLean);
      expect(fromDoc.recurringRule).toMatchObject({
        frequency: 'weekly',
        interval: 1,
        daysOfWeek: [1, 3],
      });
      expect(fromDoc.requirementIds).toEqual(['r1']);
      expect(Object.getPrototypeOf(fromDoc)).toBe(Object.prototype);
      expect(fromDoc).not.toHaveProperty('save');
    });

    it('os quatro contextos juntos formam o registro, sem sobreposição de campos', () => {
      const raw = { _id: oid(), name: 'T', deadline: new Date(), pertVariance: 4, rtmRisk: true };
      const core = Object.keys(toTaskCore(raw));
      const planning = Object.keys(toTaskPlanning(raw));
      const classification = Object.keys(toTaskClassification(raw));
      const traceability = Object.keys(toTaskTraceability(raw));

      expect(
        core.filter(
          (k) => planning.includes(k) || classification.includes(k) || traceability.includes(k),
        ),
      ).toEqual([]);
      expect(toTaskRecord(raw)).toEqual({
        ...toTaskCore(raw),
        ...toTaskPlanning(raw),
        ...toTaskClassification(raw),
        ...toTaskTraceability(raw),
      });
    });

    describe('Quest e Upkeep (Fase 9)', () => {
      it('tarefa antiga, sem o campo, é Quest e não tem pilar', () => {
        expect(toTaskClassification({})).toEqual({ kind: 'quest' });
        expect(toTaskRecord({ _id: oid(), name: 'T', deadline: new Date() })).toMatchObject({
          kind: 'quest',
        });
      });

      it('Upkeep guarda o pilar escolhido', () => {
        expect(toTaskClassification({ kind: 'upkeep', pillar: 'sleep' })).toEqual({
          kind: 'upkeep',
          pillar: 'sleep',
        });
      });

      it('Upkeep sem pilar válido fica com a Ordem', () => {
        expect(toTaskClassification({ kind: 'upkeep' })).toEqual({ kind: 'upkeep', pillar: 'order' });
        expect(toTaskClassification({ kind: 'upkeep', pillar: 'xyz' }).pillar).toBe('order');
      });

      it('o pilar de uma Quest é descartado, e valor desconhecido de kind vira Quest', () => {
        expect(toTaskClassification({ kind: 'quest', pillar: 'food' })).toEqual({ kind: 'quest' });
        expect(toTaskClassification({ kind: 'qualquer' })).toEqual({ kind: 'quest' });
      });

      it('kind e pillar são campos graváveis', () => {
        expect(TASK_FIELDS).toEqual(expect.arrayContaining(['kind', 'pillar']));
        expect(toTaskInsert({ name: 'T', kind: 'upkeep', pillar: 'food' } as any)).toMatchObject({
          kind: 'upkeep',
          pillar: 'food',
        });
      });

      it('normaliza kit na Quest (até 12 itens) e descarta em Upkeep', () => {
        const items = Array.from({ length: 14 }, (_, i) => ({
          label: `Item ${i} ` + 'x'.repeat(70),
          ready: i % 2 === 0,
        }));
        const questPlan = toTaskPlanning({ kind: 'quest', kit: [{ label: '  ' }, ...items] });
        expect(questPlan.kit).toHaveLength(12);
        expect(questPlan.kit![0].label).toHaveLength(60);
        expect(questPlan.kit![0].ready).toBe(true);

        const upkeepPlan = toTaskPlanning({
          kind: 'upkeep',
          kit: [{ label: 'Fone', ready: false }],
        });
        expect(upkeepPlan.kit).toBeUndefined();
      });
    });

    it('documento vazio é erro', () => {
      expect(() => toTaskRecord(null)).toThrow('documento vazio');
    });
  });

  describe('gravação', () => {
    it('criação leva só campos conhecidos e descarta null', () => {
      expect(
        toTaskInsert({
          name: 'T',
          deadline: new Date('2026-01-01'),
          project: null,
          experience: 10,
          prize: 2,
          id: 'x',
        } as never),
      ).toEqual({ name: 'T', deadline: new Date('2026-01-01') });
    });

    it('mudança parcial: valor vai para $set, null para $unset, undefined fica de fora', () => {
      expect(
        toTaskUpdate({ priority: 3, description: null, name: undefined, prize: 5 } as never),
      ).toEqual({ $set: { priority: 3 }, $unset: { description: '' } });
      expect(toTaskUpdate({})).toEqual({});
    });

    it('a lista de campos gravados não tem os de recompensa', () => {
      expect(TASK_FIELDS).not.toContain('experience');
      expect(TASK_FIELDS).not.toContain('prize');
      expect(TASK_FIELDS).not.toContain('_id');
    });
  });
});
