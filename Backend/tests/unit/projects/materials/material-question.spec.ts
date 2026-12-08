import { HttpException, NotFoundException } from '@nestjs/common';
import { ProjectSourcesController } from '../../../../src/projects/controllers/project-sources.controller';
import {
  MaterialQuestionService,
  MAX_QUESTIONS_PER_DAY,
  NO_MATERIAL_ANSWER,
} from '../../../../src/projects/services/materials/material-question.service';

const pid = '6b15fcc58ab09ab00647b03b';
const snippet = (materialId: string, materialName: string, page: number) => ({
  materialId,
  materialName,
  kind: 'aula' as const,
  page,
  text: `Conteúdo de ${materialName}`,
});

function setup(
  options: { found?: unknown[]; sampled?: unknown[]; today?: number; reply?: unknown } = {},
) {
  const materials = {
    retrieve: jest
      .fn()
      .mockResolvedValue(options.found ?? [snippet('a', 'aula.pdf', 3), snippet('b', 'prova.pdf', 1)]),
    sample: jest.fn().mockResolvedValue(options.sampled ?? []),
  };
  const executor = {
    generateContent: jest
      .fn()
      .mockResolvedValue(JSON.stringify(options.reply ?? { answer: 'É assim.', used: [2, 2, 9] })),
  };
  const questions = {
    countDocuments: jest.fn().mockResolvedValue(options.today ?? 0),
    create: jest.fn(),
  };
  const service = new MaterialQuestionService(materials as never, executor as never, questions as never);
  return { service, materials, executor, questions };
}

describe('MaterialQuestionService', () => {
  it('responde e cita só os trechos que o servidor enviou', async () => {
    const { service, executor, questions } = setup();
    const out = await service.ask(pid, '  O que cai na prova?  ');
    expect(out.answer).toBe('É assim.');
    // 2 repetido conta uma vez; 9 não existe
    expect(out.sources).toEqual([{ material: 'prova.pdf', page: 1 }]);
    expect(executor.generateContent.mock.calls[0][0]).toContain('O que cai na prova?');
    expect(executor.generateContent.mock.calls[0][0]).toContain('<<<MATERIAIS');
    expect(questions.create).toHaveBeenCalledWith(
      expect.objectContaining({ question: 'O que cai na prova?', answer: 'É assim.' }),
    );
  });

  it('sem palavra em comum, pergunta à IA com trechos espalhados pelos arquivos', async () => {
    const { service, executor, questions } = setup({
      found: [],
      sampled: [snippet('c', 'book.pdf', 7)],
      reply: { answer: 'Cerca de um ano.', used: [1] },
    });
    const out = await service.ask(pid, 'Quanto tempo leva?');
    expect(executor.generateContent.mock.calls[0][0]).toContain('Conteúdo de book.pdf');
    expect(out.sources).toEqual([{ material: 'book.pdf', page: 7 }]);
    expect(questions.create).toHaveBeenCalled();
  });

  it('completa o que a busca achou sem repetir trecho', async () => {
    const { service, executor } = setup({
      found: [snippet('a', 'aula.pdf', 3)],
      sampled: [snippet('a', 'aula.pdf', 3), snippet('c', 'book.pdf', 7)],
    });
    await service.ask(pid, 'O que cai?');
    const prompt = executor.generateContent.mock.calls[0][0] as string;
    expect(prompt.match(/Conteúdo de aula\.pdf/g)).toHaveLength(1);
    expect(prompt).toContain('Conteúdo de book.pdf');
  });

  it('sem nenhum arquivo lido, não gasta IA nem conta no limite', async () => {
    const { service, executor, questions } = setup({ found: [] });
    const out = await service.ask(pid, 'Assunto ausente');
    expect(out.answer).toBe(NO_MATERIAL_ANSWER);
    expect(executor.generateContent).not.toHaveBeenCalled();
    expect(questions.create).not.toHaveBeenCalled();
  });

  it('para no limite diário antes de chamar a IA', async () => {
    const { service, executor } = setup({ today: MAX_QUESTIONS_PER_DAY });
    await expect(service.ask(pid, 'Mais uma?')).rejects.toThrow(HttpException);
    expect(executor.generateContent).not.toHaveBeenCalled();
  });
});

describe('ProjectSourcesController', () => {
  it('confere o projeto antes de responder', async () => {
    const research = { saved: jest.fn().mockResolvedValue([]) };
    const projects = { findOne: jest.fn().mockResolvedValue(null) };
    const controller = new ProjectSourcesController(projects as never, research as never, {} as never);
    await expect(controller.web(pid)).rejects.toThrow(NotFoundException);
    expect(research.saved).not.toHaveBeenCalled();
    projects.findOne.mockResolvedValue({ _id: pid });
    await expect(controller.web(pid)).resolves.toEqual([]);
  });
});
