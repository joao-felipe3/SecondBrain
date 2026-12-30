import {
  buildFallbackFlashcards,
  buildFallbackQuiz,
  computeQuizScore,
  dedupeCards,
  gradeObjective,
  normalizeQuizQuestions,
  toClientQuestion,
} from '@src/academy/academy-practice.rules';

describe('academy-practice.rules (Fase 18, Fatia 3)', () => {
  it('remove flashcards duplicados ignorando caixa/pontuação final e respeita o limite', () => {
    const existing = ['O que é closure?'];
    const incoming = [
      { front: '  o que é   closure  ', back: 'Duplicado' },
      { front: 'Qual a diferença entre let e const?', back: 'Reatribuição.' },
      { front: 'Qual a diferença entre let e const', back: 'Duplicado no mesmo lote' },
      { front: 'Como funciona hoisting?', back: 'Elevação de declarações.' },
    ];
    const result = dedupeCards(existing, incoming, 1);
    expect(result).toHaveLength(1);
    expect(result[0]?.front).toBe('Qual a diferença entre let e const?');
  });

  it('gera flashcards de fallback a partir de resumos, objetivos ou título', () => {
    const fromSummary = buildFallbackFlashcards({
      moduleTitle: 'Closures',
      moduleSummary: 'Escopo léxico.',
      objectives: ['Criar fábrica com estado'],
      summaries: [
        {
          id: 'sum-1',
          depth: 'eli10',
          summary: 'Função com mochila de variáveis.',
          analogy: 'Mochila de ferramentas.',
          keyPoints: ['Escopo léxico'],
          checkQuestion: 'Por que a variável não some?',
          source: 'rule',
          generatedAt: new Date(),
        },
      ],
      count: 4,
    });
    expect(fromSummary.length).toBe(3);
    expect(fromSummary[0]?.front).toContain('Escopo léxico');

    const minimal = buildFallbackFlashcards({
      moduleTitle: 'Módulo vazio',
      moduleSummary: '',
      objectives: [],
      summaries: [],
      count: 5,
    });
    expect(minimal.length).toBe(2);
  });

  it('normaliza questões rebaixando objetiva inválida e código não solicitado para discursiva', () => {
    const questions = normalizeQuizQuestions(
      [
        {
          kind: 'multiple-choice',
          prompt: 'Opção válida',
          options: ['A', 'B', 'C'],
          correctIndex: 1,
          modelAnswer: 'B',
          explanation: 'Porque sim',
        },
        {
          kind: 'multiple-choice',
          prompt: 'Índice inválido',
          options: ['A', 'B'],
          correctIndex: 4,
        },
        {
          kind: 'code',
          prompt: 'Corrija o código',
          codeLanguage: 'ts',
        },
        {
          kind: 'short-answer',
          prompt: '   ',
        },
      ],
      false,
    );

    expect(questions.map((q) => q.id)).toEqual(['q-1', 'q-2', 'q-3']);
    expect(questions[0]?.kind).toBe('multiple-choice');
    expect(questions[1]?.kind).toBe('short-answer');
    expect(questions[1]?.options).toEqual([]);
    expect(questions[2]?.kind).toBe('short-answer');
    expect(questions[2]?.codeLanguage).toBeNull();
  });

  it('corrige objetivas, calcula média ignorando nulos e esconde gabarito enquanto aberto', () => {
    const mc = normalizeQuizQuestions(
      [
        {
          kind: 'multiple-choice',
          prompt: '2 + 2 = ?',
          options: ['3', '4'],
          correctIndex: 1,
          modelAnswer: '4',
          explanation: 'Soma básica',
        },
      ],
      false,
    )[0];

    expect(gradeObjective(mc, 1)).toEqual({ verdict: 'correct', scorePercent: 100 });
    expect(gradeObjective(mc, 0)).toEqual({ verdict: 'incorrect', scorePercent: 0 });
    expect(computeQuizScore([{ scorePercent: 100 }, { scorePercent: null }, { scorePercent: 50 }])).toBe(
      75,
    );
    expect(computeQuizScore([{ scorePercent: null }])).toBeNull();

    const hidden = toClientQuestion(mc, false);
    expect(hidden.correctIndex).toBeUndefined();
    expect(hidden.modelAnswer).toBeUndefined();
    expect(hidden.explanation).toBeUndefined();

    const revealed = toClientQuestion(mc, true);
    expect(revealed.correctIndex).toBe(1);
    expect(revealed.modelAnswer).toBe('4');

    const fallbackQuiz = buildFallbackQuiz({
      moduleTitle: 'Tema',
      moduleSummary: '',
      objectives: [],
      summaries: [],
      count: 3,
    });
    expect(fallbackQuiz.length).toBe(2);
    expect(fallbackQuiz.every((q) => q.kind === 'short-answer')).toBe(true);
  });
});
