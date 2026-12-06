import {
  CHARS_PER_TOKEN,
  ContextWindowManager,
  estimateTokens,
  shortenText,
} from '@src/ai/context/context-window';
import { buildSuggestAnswerPrompt } from '@src/ai/prompts/projects/planning.prompts';

const INSTRUCTIONS = 'INSTRUÇÕES FIXAS: responda em português e só com o texto.';
const build = (history: string[]) =>
  `${INSTRUCTIONS}\n${history.map((h, i) => `Pergunta ${i + 1}: ${h}`).join('\n')}\nFIM DAS INSTRUÇÕES`;

describe('janela de contexto (Fase 7, Onda D, item 11)', () => {
  it('estima ~4 caracteres por token', () => {
    expect(CHARS_PER_TOKEN).toBe(4);
    expect(estimateTokens('')).toBe(0);
    expect(estimateTokens('abcd')).toBe(1);
    expect(estimateTokens('abcde')).toBe(2);
  });

  it('histórico que cabe não muda nada', async () => {
    const history = ['a', 'b', 'c'];
    const result = await ContextWindowManager.fitHistory({ budgetTokens: 1000, history, build });
    expect(result).toMatchObject({ omitted: 0, shortened: false, overBudget: false, history });
    expect(result.prompt).toBe(build(history));
  });

  it('histórico longo nunca passa do orçamento e as instruções nunca são cortadas', async () => {
    for (const size of [5, 20, 80, 300]) {
      const history = Array.from({ length: size }, (_, i) => `resposta ${i} `.repeat(40));
      const budget = 600;
      const result = await ContextWindowManager.fitHistory({
        budgetTokens: budget,
        history,
        build,
        shorten: shortenText,
      });
      expect(result.tokens).toBeLessThanOrEqual(budget);
      expect(result.overBudget).toBe(false);
      expect(result.prompt.startsWith(INSTRUCTIONS)).toBe(true);
      expect(result.prompt.endsWith('FIM DAS INSTRUÇÕES')).toBe(true);
      // a mais nova fica (no mínimo encurtada)
      expect(result.prompt).toContain(`resposta ${size - 1}`);
    }
  });

  it('com marcador, as antigas viram o marcador e a numeração continua certa', async () => {
    const history = ['x'.repeat(400), 'y'.repeat(400), 'última'];
    const result = await ContextWindowManager.fitHistory({
      budgetTokens: estimateTokens(build(['-', '-', 'última'])) + 30,
      history,
      build,
      omit: () => '(omitida)',
    });
    expect(result.history).toEqual(['(omitida)', '(omitida)', 'última']);
    expect(result.prompt).toContain('Pergunta 3: última');
    expect(result.omitted).toBe(2);
  });

  it('sem marcador, as antigas saem e as `keepLast` mais novas ficam', async () => {
    const history = ['a'.repeat(400), 'b'.repeat(400), 'c'.repeat(40), 'd'.repeat(40)];
    const result = await ContextWindowManager.fitHistory({
      budgetTokens: 80,
      history,
      build,
      keepLast: 2,
    });
    expect(result.history).toEqual(['c'.repeat(40), 'd'.repeat(40)]);
    expect(result.omitted).toBe(2);
  });

  it('se nem as instruções cabem, avisa em vez de cortá-las', async () => {
    const result = await ContextWindowManager.fitHistory({
      budgetTokens: 5,
      history: ['a', 'b'],
      build,
      shorten: shortenText,
    });
    expect(result.overBudget).toBe(true);
    expect(result.prompt).toContain(INSTRUCTIONS);
  });

  it('usa o orçamento do prompt no registro e a contagem exata quando há', async () => {
    expect(ContextWindowManager.budgetFor('projects.catchball-suggest-answer')).toBe(3000);
    const countTokens = jest.fn().mockResolvedValue(42);
    const result = await ContextWindowManager.fitHistory({
      promptId: 'projects.catchball-suggest-answer',
      history: ['ok'],
      build,
      countTokens,
    });
    expect(result.tokens).toBe(42);
    expect(countTokens).toHaveBeenCalledWith(build(['ok']));

    const failing = jest.fn().mockRejectedValue(new Error('rede'));
    const fallback = await ContextWindowManager.fitHistory({
      budgetTokens: 999,
      history: ['ok'],
      build,
      countTokens: failing,
    });
    expect(fallback.tokens).toBe(estimateTokens(build(['ok'])));
  });

  it('no Catchball de verdade: 40 respostas enormes cabem no orçamento do registro', async () => {
    const previousAnswers = Array.from(
      { length: 40 },
      (_, i) => `Minha resposta ${i}: ${'detalhe '.repeat(300)}`,
    );
    const result = await ContextWindowManager.fitHistory({
      promptId: 'projects.catchball-suggest-answer',
      history: previousAnswers,
      build: (answers) =>
        buildSuggestAnswerPrompt({
          questionIndex: 40,
          question: 'E o prazo?',
          projectContext: 'Chinês',
          previousAnswers: answers,
        }),
      omit: () => '(omitida)',
      shorten: shortenText,
    });
    expect(result.tokens).toBeLessThanOrEqual(3000);
    expect(result.prompt).toContain('Retorne APENAS o texto da resposta sugerida');
    expect(result.prompt).toContain('Pergunta 40: Minha resposta 39');
  });
});
