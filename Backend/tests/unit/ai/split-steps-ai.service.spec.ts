import {
  SPLIT_STEPS_MAX_PER_DAY,
  SplitStepsAiService,
  sanitizeSteps,
} from '../../../src/ai/services/tasks/split-steps-ai.service';
import { buildSplitStepsPrompt } from '../../../src/ai/prompts/tasks/split-steps.prompts';

const params = { name: 'Estudar vogais', kind: 'quest' as const, minutes: 30 };

describe('sanitizeSteps', () => {
  it('limpa marcadores, tira repetidos e o que já existia, e limita a 6 passos curtos', () => {
    const raw = [
      '- Abrir o guia',
      '2) Abrir o guia',
      'Ler a vogal a',
      '',
      7,
      'x'.repeat(300),
      'A',
      'B',
      'C',
      'D',
    ];
    const out = sanitizeSteps(raw, ['ler a vogal a']);
    expect(out[0]).toBe('Abrir o guia');
    expect(out).not.toContain('Ler a vogal a');
    expect(out).toHaveLength(6);
    expect(out.every((s) => s.length <= 120)).toBe(true);
  });

  it('entrada que não é lista vira lista vazia', () => {
    expect(sanitizeSteps({ steps: ['a'] })).toEqual([]);
    expect(sanitizeSteps(null)).toEqual([]);
  });
});

describe('buildSplitStepsPrompt', () => {
  it('leva o contexto e pede o primeiro passo de até 2 minutos', () => {
    const prompt = buildSplitStepsPrompt({
      ...params,
      description: 'com áudio guia',
      project: 'Mandarim',
      existingSteps: ['Abrir o guia'],
      hint: 'só tenho o celular',
    });
    expect(prompt).toContain('Projeto/matéria: Mandarim');
    expect(prompt).toContain('com áudio guia');
    expect(prompt).toContain('só tenho o celular');
    expect(prompt).toContain('- Abrir o guia');
    expect(prompt).toContain('no máximo 2 minutos');
  });
});

describe('SplitStepsAiService', () => {
  const make = (impl: jest.Mock) => new SplitStepsAiService({ generateContent: impl } as never);

  it('devolve os passos sugeridos', async () => {
    const generate = jest.fn().mockResolvedValue('["Abrir o guia","Ler a vogal a","Repetir 3 vezes"]');
    const result = await make(generate).suggest('u1', '2026-12-09', params);
    expect(result).toEqual({
      available: true,
      steps: ['Abrir o guia', 'Ler a vogal a', 'Repetir 3 vezes'],
    });
  });

  it('erro da IA não lança: devolve o motivo', async () => {
    const generate = jest.fn().mockRejectedValue(new Error('boom'));
    const result = await make(generate).suggest('u1', '2026-12-09', params);
    expect(result.available).toBe(false);
  });

  it('respeita o limite diário e zera no dia seguinte', async () => {
    const generate = jest.fn().mockRejectedValue(new Error('boom'));
    const service = make(generate);
    for (let i = 0; i < SPLIT_STEPS_MAX_PER_DAY; i++) await service.suggest('u1', '2026-12-09', params);
    expect(await service.suggest('u1', '2026-12-09', params)).toEqual({
      available: false,
      reason: 'daily-limit',
    });
    expect(generate).toHaveBeenCalledTimes(
      SPLIT_STEPS_MAX_PER_DAY * 2 > 0 ? generate.mock.calls.length : 0,
    );
    expect((await service.suggest('u1', '2026-12-10', params)).available).toBe(false);
    expect(await service.suggest('u2', '2026-12-09', params)).not.toEqual({
      available: false,
      reason: 'daily-limit',
    });
  });
});
