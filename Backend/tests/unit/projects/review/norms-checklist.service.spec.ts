import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  MAX_NORMS_ITEMS,
  NormsChecklistService,
  sanitizeNormsItems,
} from '../../../../src/projects/services/review/norms-checklist.service';

const pid = '6b15fcc58ab09ab00647b03b';

function setup(opts: { reply?: string; project?: unknown } = {}) {
  const projects = {
    findById: jest
      .fn()
      .mockResolvedValue(opts.project === undefined ? { name: 'Morar na China' } : opts.project),
  };
  const research = {
    research: jest.fn().mockResolvedValue({
      method: '**Visto X**: pedir com 60 dias.',
      sources: [{ title: 'gov', url: 'https://gov.cn' }],
      cached: false,
    }),
    latest: jest.fn().mockResolvedValue({
      method: 'm',
      sources: [
        { title: 'gov', url: 'https://gov.cn' },
        { title: 'ruim', url: 'javascript:alert(1)' },
      ],
    }),
  };
  const executor = {
    generateContent: jest.fn().mockResolvedValue(
      opts.reply ??
        JSON.stringify({
          items: [{ item: 'Pedir o visto X', detail: '60 dias antes' }, { item: 'pedir o visto x' }],
        }),
    ),
  };
  const tasks = { create: jest.fn().mockResolvedValue({ _id: 't1' }) };
  const service = new NormsChecklistService(
    projects as never,
    research as never,
    executor as never,
    tasks as never,
  );
  return { service, research, executor, tasks };
}

describe('sanitizeNormsItems', () => {
  it('apara, descarta vazio e repetido e limita a quantidade', () => {
    expect(
      sanitizeNormsItems([{ item: ' A ' }, { item: 'a' }, { item: '' }, { item: 'B', detail: ' d ' }]),
    ).toEqual([{ item: 'A' }, { item: 'B', detail: 'd' }]);
    const many = Array.from({ length: 40 }, (_, i) => ({ item: `i${i}` }));
    expect(sanitizeNormsItems(many)).toHaveLength(MAX_NORMS_ITEMS);
    expect(sanitizeNormsItems(undefined)).toEqual([]);
  });
});

describe('NormsChecklistService', () => {
  it('pesquisa os requisitos e propõe itens limpos, sem criar nada', async () => {
    const { service, research, executor, tasks } = setup();
    const out = await service.propose(pid);
    expect(research.research).toHaveBeenCalledWith(pid, { kind: 'norms' });
    expect((executor.generateContent.mock.calls[0] as string[])[0]).toContain('<<<PESQUISA');
    expect(out.items).toEqual([{ item: 'Pedir o visto X', detail: '60 dias antes' }]);
    expect(tasks.create).not.toHaveBeenCalled();
  });

  it('projeto inexistente, 404 sem buscar', async () => {
    const { service, research } = setup({ project: null });
    await expect(service.propose(pid)).rejects.toThrow(NotFoundException);
    expect(research.research).not.toHaveBeenCalled();
  });

  it('cria a tarefa com o checklist aceito e só as fontes http(s) na descrição', async () => {
    const { service, tasks } = setup();
    const out = await service.createTask(pid, {
      items: [' Pedir o visto X ', 'Pedir o visto X', 'Reservar'],
    });
    expect(out).toEqual({ taskId: 't1', items: 2 });
    const dto = tasks.create.mock.calls[0][0];
    expect(dto).toMatchObject({ project: pid, checklist: ['Pedir o visto X', 'Reservar'] });
    expect(dto.description).toContain('https://gov.cn');
    expect(dto.description).not.toContain('javascript:');
  });

  it('sem itens, 400 e nenhuma tarefa', async () => {
    const { service, tasks } = setup();
    await expect(service.createTask(pid, { items: ['  '] })).rejects.toThrow(BadRequestException);
    expect(tasks.create).not.toHaveBeenCalled();
  });
});
