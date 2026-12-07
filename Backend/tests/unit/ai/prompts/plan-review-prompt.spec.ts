import { buildPlanReviewPrompt } from '../../../../src/ai/prompts/projects/plan-review.prompts';
import { parseAiOutput } from '../../../../src/ai/guardrails/validated-generation';
import { getPrompt } from '../../../../src/ai/registry/prompt-registry';

const input = {
  projectName: 'IA',
  objective: 'Passar na prova',
  pace: 'situação tight',
  packages: [
    {
      id: 'p1',
      path: 'Fundamentos > Busca',
      hours: 40,
      doneHours: 10,
      order: 1,
      deliverable: 'Fundamentos',
    },
  ],
  results: [
    { date: '2026-12-01', kind: 'simulado', title: 'S1', scorePct: 45, weakTopics: ['Lógica 20%'] },
  ],
  examTopics: [{ name: 'Lógica', count: 3 }],
  rejected: ['remove: tirar lógica'],
};

describe('prompt projects.plan-review', () => {
  it('leva o plano, os resultados, os tópicos de prova e as recusas', () => {
    const prompt = buildPlanReviewPrompt(input);
    for (const piece of [
      'id=p1',
      '10h feitas',
      'simulado "S1": 45%',
      'Lógica 20%',
      'Lógica (3x)',
      'remove: tirar lógica',
    ]) {
      expect(prompt).toContain(piece);
    }
  });

  it('sem resultados nem provas, avisa isso em vez de inventar', () => {
    const prompt = buildPlanReviewPrompt({ ...input, results: [], examTopics: [], rejected: [] });
    expect(prompt).toContain('(nenhum resultado informado)');
    expect(prompt).toContain('(sem provas antigas)');
  });

  it('a saída é validada: ação desconhecida ou sem motivo é recusada', () => {
    const def = getPrompt('projects.plan-review');
    const ok = parseAiOutput(
      def,
      '{"summary":"ok","diffs":[{"action":"resize","packageId":"p1","hours":30,"reason":"r","evidence":"e"}]}',
    );
    expect(ok.ok).toBe(true);
    expect(
      parseAiOutput(def, '{"summary":"x","diffs":[{"action":"apagar","reason":"r","evidence":"e"}]}').ok,
    ).toBe(false);
    expect(parseAiOutput(def, '{"summary":"x","diffs":[{"action":"remove","packageId":"p1"}]}').ok).toBe(
      false,
    );
  });
});
