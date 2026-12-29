import {
  buildFallbackPlan,
  clampMinutes,
  DEFAULT_STUDY_PRIVACY,
  DEFAULT_TUTOR_CONFIG,
  materializeStudyPlan,
  sanitizeContextForAi,
  summarizeStudyTrack,
  type StudyModuleData,
} from '@src/academy/academy.rules';

describe('academy.rules (Fase 18, Fatia 1)', () => {
  it('respeita as chaves de privacidade e nunca vaza base ou histórico desligados para a IA', () => {
    const restricted = sanitizeContextForAi({
      topic: 'Sistemas Distribuídos',
      goal: 'Entender consenso e Raft',
      currentBackground: 'Dado sensível sobre minha carreira anterior',
      weeklyHours: 6,
      tutor: DEFAULT_TUTOR_CONFIG,
      privacy: {
        ...DEFAULT_STUDY_PRIVACY,
        shareBackground: false,
        shareStudyHistory: false,
      },
      completedModuleTitles: ['Módulo 1 privado', 'Módulo 2 privado'],
    });

    expect(restricted.background).toBe('');
    expect(restricted.completedHistory).toEqual([]);

    const shared = sanitizeContextForAi({
      topic: 'Sistemas Distribuídos',
      goal: 'Entender consenso e Raft',
      currentBackground: 'Já programo em TypeScript há 3 anos',
      weeklyHours: 6,
      tutor: { name: 'Arquimedes', tone: 'socratic', complexity: 'advanced' },
      privacy: {
        ...DEFAULT_STUDY_PRIVACY,
        shareBackground: true,
        shareStudyHistory: true,
      },
      completedModuleTitles: ['Introdução a redes'],
    });

    expect(shared.background).toBe('Já programo em TypeScript há 3 anos');
    expect(shared.completedHistory).toEqual(['Introdução a redes']);
  });

  it('gera plano de fallback com módulos de aquecimento e preserva módulos concluídos', () => {
    const draft = buildFallbackPlan({
      topic: 'Filosofia Grega',
      goal: 'Ler os pré-socráticos',
      currentBackground: '',
      complexity: 'beginner',
      weeklyHours: 4,
    });

    expect(draft.prerequisites.some((pre) => pre.needsWarmup)).toBe(true);
    expect(draft.modules.length).toBeGreaterThanOrEqual(4);

    const existingCompleted: StudyModuleData[] = [
      {
        id: 'mod-done-1',
        order: 0,
        title: 'Fundamentos de Filosofia Grega',
        summary: 'Já concluído',
        kind: 'core',
        estimatedMinutes: 40,
        status: 'completed',
        objectives: ['Resumo pronto'],
        resources: [],
        summaries: [],
        completedAt: new Date('2026-12-29T10:00:00Z'),
      },
    ];

    const { prerequisites, modules } = materializeStudyPlan(draft, existingCompleted);

    expect(prerequisites.filter((p) => p.status === 'needs-warmup').length).toBeGreaterThan(0);
    expect(modules[0]?.id).toBe('mod-done-1');
    expect(modules.some((mod) => mod.kind === 'warmup')).toBe(true);
    expect(modules.filter((m) => m.title === 'Fundamentos de Filosofia Grega')).toHaveLength(1);
    expect(modules.map((m) => m.order)).toEqual(modules.map((_, i) => i));
  });

  it('calcula resumo de progresso e limita minutos entre 15 e 360', () => {
    expect(clampMinutes(5)).toBe(15);
    expect(clampMinutes(500)).toBe(360);
    expect(clampMinutes(45.4)).toBe(45);

    const summary = summarizeStudyTrack(
      [
        {
          id: 'mod-1',
          order: 0,
          title: 'Aquecimento',
          summary: '',
          kind: 'warmup',
          estimatedMinutes: 30,
          status: 'completed',
          objectives: [],
          resources: [
            {
              id: 'res-1',
              title: 'Guia oficial',
              url: 'https://developer.mozilla.org/',
              kind: 'docs',
              note: '',
              source: 'curation',
              addedAt: new Date(),
            },
          ],
          summaries: [
            {
              id: 'sum-1',
              depth: 'eli10',
              summary: 'Explicação simples',
              analogy: 'Como peças de lego',
              keyPoints: ['Base'],
              checkQuestion: 'O que faz?',
              source: 'rule',
              generatedAt: new Date(),
            },
          ],
          completedAt: new Date(),
        },
        {
          id: 'mod-2',
          order: 1,
          title: 'Núcleo',
          summary: '',
          kind: 'core',
          estimatedMinutes: 60,
          status: 'pending',
          objectives: [],
          resources: [],
          summaries: [],
          completedAt: null,
        },
      ],
      [
        {
          id: 'pre-1',
          topic: 'Vocabulário',
          reason: 'Base',
          status: 'needs-warmup',
          warmupModuleId: 'mod-1',
        },
      ],
    );

    expect(summary).toEqual({
      totalModules: 2,
      completedModules: 1,
      warmupCount: 1,
      needsWarmupCount: 1,
      totalEstimatedMinutes: 90,
      remainingMinutes: 60,
      progressPercent: 50,
      resourcesCount: 1,
      summariesCount: 1,
    });
  });
});
