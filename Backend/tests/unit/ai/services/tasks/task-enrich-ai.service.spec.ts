import {
  TaskEnrichAiService,
  buildTaskEnrichFallback,
} from '../../../../../src/ai/services/tasks/task-enrich-ai.service';
import type { GeminiExecutorService } from '../../../../../src/ai/services/core/gemini-executor.service';

describe('TaskEnrichAiService', () => {
  it('returns validated AI output when Gemini responds with valid JSON', async () => {
    const geminiExecutor = {
      generateContent: jest.fn().mockResolvedValue(
        JSON.stringify({
          description: 'Escrever resumo objetivo do capítulo 3.',
          successCriteria: 'Resumo salvo com os 5 conceitos principais.',
          definitionOfDone: 'Arquivo revisado e pronto para revisão.',
          steps: [
            'Abrir as anotações do capítulo 3',
            'Listar os 5 conceitos centrais',
            'Redigir e revisar o resumo final',
          ],
        }),
      ),
    } as unknown as GeminiExecutorService;

    const service = new TaskEnrichAiService(geminiExecutor);
    const result = await service.enrich({
      name: 'Resumir capítulo 3',
      kind: 'quest',
      effectiveType: 'subtask',
    });

    expect(result.source).toBe('ai');
    expect(result.description).toBe('Escrever resumo objetivo do capítulo 3.');
    expect(result.successCriteria).toBe('Resumo salvo com os 5 conceitos principais.');
    expect(result.steps).toHaveLength(3);
  });

  it('falls back deterministically when AI fails or returns invalid output', async () => {
    const geminiExecutor = {
      generateContent: jest.fn().mockRejectedValue(new Error('402 credits')),
    } as unknown as GeminiExecutorService;

    const service = new TaskEnrichAiService(geminiExecutor);
    const result = await service.enrich({
      name: 'Lavar a louça',
      kind: 'upkeep',
      pillar: 'order',
      effectiveType: 'quick',
    });

    expect(result.source).toBe('fallback');
    expect(result.description).toContain('Lavar a louça');
    expect(result.successCriteria).toContain('Lavar a louça');
    expect(result.steps.length).toBeGreaterThanOrEqual(3);
  });

  it('tailors fallback steps to habit and complex profiles', () => {
    const habit = buildTaskEnrichFallback({
      name: 'Meditar',
      kind: 'upkeep',
      effectiveType: 'habit',
    });
    expect(habit.steps[1]).toContain('hábito');

    const complex = buildTaskEnrichFallback({
      name: 'Migrar módulo',
      kind: 'quest',
      effectiveType: 'complex',
    });
    expect(complex.steps).toHaveLength(4);
  });
});
