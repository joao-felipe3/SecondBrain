import {
  AgentQuestionsService,
  DEADLINE_QUESTION,
  HOURS_QUESTION,
} from '../../../../src/projects/agent/agent-questions.service';
import { SmartStep } from '../../../../src/projects/agent/steps/smart.step';

const pid = '6b15fcc58ab09ab00647b03b';
const saved = {
  summary: 'Passar no HSK 4',
  weeklyHours: 8,
  deadline: new Date('2030-07-31T12:00:00Z'),
};

function setup(options: { smart?: object; reply?: unknown } = {}) {
  const projects = {
    findOne: jest.fn().mockResolvedValue({ name: 'Chinês', smartObjective: options.smart }),
  };
  const materials = {
    retrieve: jest
      .fn()
      .mockResolvedValue([{ materialName: 'edital.pdf', page: 2, text: 'A prova é em julho' }]),
  };
  const research = { contextFor: jest.fn().mockResolvedValue(null) };
  const executor = {
    generateContent: jest.fn().mockResolvedValue(
      JSON.stringify(
        options.reply ?? {
          questions: [
            { question: 'Qual nível quer atingir?', suggestedAnswer: 'HSK 4', source: 1 },
            { question: 'Qual seu ponto de partida?', source: 1 },
          ],
        },
      ),
    ),
  };
  const service = new AgentQuestionsService(
    projects as never,
    materials as never,
    research as never,
    executor as never,
  );
  return { service, executor, projects };
}

describe('AgentQuestionsService', () => {
  it('monta a fonte no servidor e só quando há sugestão', async () => {
    const { service } = setup({ smart: saved });
    await expect(service.questions(pid)).resolves.toEqual([
      { question: 'Qual nível quer atingir?', suggestedAnswer: 'HSK 4', source: 'edital.pdf, p.2' },
      { question: 'Qual seu ponto de partida?', suggestedAnswer: '', source: null },
    ]);
  });

  it('sem SMART salvo, garante as perguntas de horas e prazo', async () => {
    const { service } = setup({ reply: { questions: [] } });
    const out = await service.questions(pid);
    expect(out.map((q) => q.question)).toEqual([HOURS_QUESTION, DEADLINE_QUESTION]);
  });

  it('com o essencial salvo, pode não haver pergunta nenhuma; o salvo vai no prompt', async () => {
    const { service, executor } = setup({ smart: saved, reply: { questions: [] } });
    await expect(service.questions(pid)).resolves.toEqual([]);
    expect(executor.generateContent.mock.calls[0][0]).toContain('Passar no HSK 4');
    expect(executor.generateContent.mock.calls[0][0]).toContain('2030-07-31');
  });
});

describe('SmartStep com respostas', () => {
  it('leva o SMART salvo no contexto para não perder o que já estava decidido', async () => {
    const projects = { findOne: jest.fn().mockResolvedValue({ name: 'Chinês', smartObjective: saved }) };
    const planning = { generateSmartFrom: jest.fn().mockResolvedValue({}) };
    const step = new SmartStep(projects as never, planning as never);
    await step.run({
      projectId: pid,
      input: { answers: ['Ponto de partida? Zero'] },
      draft: {},
      feedback: [],
    });
    const [call] = planning.generateSmartFrom.mock.calls[0];
    expect(call.projectContext).toContain('Horas por semana: 8');
    expect(call.answers).toEqual(['Ponto de partida? Zero']);
  });
});
