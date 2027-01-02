import {
  computeTrackMastery,
  renderTrackMarkdown,
  slugifyFilename,
  tierForProficiency,
} from '@src/academy/academy-mastery.rules';
import {
  DEFAULT_STUDY_PRIVACY,
  DEFAULT_TUTOR_CONFIG,
  summarizeStudyTrack,
} from '@src/academy/academy.rules';
import type { StudyTrackResponse } from '@src/academy/academy.service';

function makeTrack(): StudyTrackResponse {
  const modules: StudyTrackResponse['modules'] = [
    {
      id: 'mod-1',
      order: 0,
      title: 'Ownership e Borrow Checker',
      summary: 'Posse única de memória.',
      kind: 'core',
      estimatedMinutes: 30,
      status: 'completed',
      objectives: ['Explicar move vs borrow'],
      resources: [
        {
          id: 'res-1',
          title: 'The Rust Book',
          url: 'https://doc.rust-lang.org/book/',
          kind: 'docs',
          note: '',
          source: 'curation',
          addedAt: new Date('2026-12-29T10:00:00Z'),
        },
      ],
      summaries: [
        {
          id: 'sum-1',
          depth: 'eli10',
          summary: 'Cada caixa tem um único dono.',
          analogy: 'Como a chave de um armário.',
          keyPoints: ['Um único dono'],
          checkQuestion: 'Por que move invalida a variável antiga?',
          source: 'ai',
          generatedAt: new Date('2026-12-29T10:00:00Z'),
        },
      ],
      quickNotes: 'Anotação de foco: lembrar de &mut.',
      completedAt: new Date('2026-12-29T12:00:00Z'),
    },
    {
      id: 'mod-2',
      order: 1,
      title: 'Lifetimes',
      summary: 'Validade de referências.',
      kind: 'practice',
      estimatedMinutes: 45,
      status: 'pending',
      objectives: [],
      resources: [],
      summaries: [],
      quickNotes: '',
      completedAt: null,
    },
  ];

  const prerequisites = [
    {
      id: 'pre-1',
      topic: 'Stack vs Heap',
      reason: 'Base de memória',
      status: 'known' as const,
      warmupModuleId: null,
    },
  ];

  return {
    id: '507f1f77bcf86cd799439011',
    title: 'Rust & Sistemas Seguros',
    topic: 'Rust',
    goal: 'Construir um CLI',
    currentBackground: '',
    weeklyHours: 5,
    projectId: null,
    projectSkips: [],
    status: 'active',
    tutor: { ...DEFAULT_TUTOR_CONFIG, name: 'Arquimedes' },
    privacy: { ...DEFAULT_STUDY_PRIVACY },
    prerequisites,
    modules,
    roadmapSource: 'ai',
    lastPlannedAt: null,
    deepResearch: {
      status: 'completed',
      taskId: 't-1',
      model: 'deep-research-pro',
      startedAt: new Date('2026-12-29T09:00:00Z'),
      completedAt: new Date('2026-12-29T09:15:00Z'),
      report: 'Relatório completo sobre Rust.',
      sources: [{ title: 'Rust Reference', url: 'https://doc.rust-lang.org/reference/', mentions: 2 }],
      error: null,
    },
    summary: summarizeStudyTrack(modules, prerequisites),
  };
}

describe('academy-mastery.rules (Fase 18, Fatia 5)', () => {
  it('calcula proficiência por módulo e geral combinando status, SRS, quiz e foco', () => {
    const track = makeTrack();
    const mastery = computeTrackMastery({
      track,
      flashcards: [
        {
          moduleId: 'mod-1',
          front: 'O que é move?',
          back: 'Transferência de posse.',
          source: 'ai',
          srs: { intervalDays: 25, repetitions: 4, easeFactor: 2.5 },
        },
      ],
      quizzes: [
        {
          moduleId: 'mod-1',
          moduleTitle: 'Ownership e Borrow Checker',
          status: 'graded',
          scorePercent: 90,
          questionsCount: 4,
          gradedAt: new Date('2026-12-29T12:00:00Z'),
        },
      ],
      sessions: [
        {
          moduleId: 'mod-1',
          moduleTitle: 'Ownership e Borrow Checker',
          durationMinutes: 30,
          pomodorosCompleted: 1,
          rpe: 5,
          stuckSignal: false,
          copingUsed: 'none',
          endedAt: new Date('2026-12-29T11:30:00Z'),
        },
      ],
    });

    expect(mastery.modules[0]?.proficiency).toBe(98);
    expect(mastery.modules[0]?.tier).toBe('master');
    expect(mastery.modules[1]?.proficiency).toBe(0);
    expect(mastery.overallProficiency).toBe(49);
    expect(mastery.tier).toBe('apprentice');
    expect(tierForProficiency(75)).toBe('master');
    expect(mastery.totals.flashcardsMature).toBe(1);
    expect(mastery.totals.averageQuizScore).toBe(90);
  });

  it('exporta Markdown completo com roadmap, notas, resumos, pesquisa, flashcards, quizzes, sessões e chat', () => {
    const track = makeTrack();
    const mastery = computeTrackMastery({ track, flashcards: [], quizzes: [], sessions: [] });

    expect(slugifyFilename('Rust & Sistemas Seguros!')).toBe('rust-sistemas-seguros');
    expect(slugifyFilename('   ')).toBe('trilha-academia');

    const md = renderTrackMarkdown({
      track,
      mastery,
      flashcards: [
        {
          moduleId: 'mod-1',
          front: 'O que é move?',
          back: 'Transferência de posse.',
          source: 'ai',
          srs: { intervalDays: 6, repetitions: 2, easeFactor: 2.5 },
        },
      ],
      quizzes: [
        {
          moduleId: 'mod-1',
          moduleTitle: 'Ownership e Borrow Checker',
          status: 'graded',
          scorePercent: 85,
          questionsCount: 4,
          gradedAt: new Date('2026-12-29T12:00:00Z'),
        },
      ],
      sessions: [
        {
          moduleId: 'mod-1',
          moduleTitle: 'Ownership e Borrow Checker',
          durationMinutes: 25,
          pomodorosCompleted: 1,
          rpe: 6,
          stuckSignal: false,
          copingUsed: 'micro-exercise',
          endedAt: new Date('2026-12-29T11:00:00Z'),
        },
      ],
      messages: [
        { role: 'user', content: 'Por que precisa de borrow?', links: [] },
        {
          role: 'tutor',
          content: 'Para evitar data races em tempo de compilação.',
          links: [{ title: 'Rust Book', url: 'https://doc.rust-lang.org/book/' }],
        },
      ],
      exportedAt: new Date('2026-12-29T23:00:00Z'),
    });

    expect(md).toContain('# Rust & Sistemas Seguros');
    expect(md).toContain('Anotação de foco: lembrar de &mut.');
    expect(md).toContain('Como a chave de um armário.');
    expect(md).toContain('Relatório completo sobre Rust.');
    expect(md).toContain('## Flashcards (1)');
    expect(md).toContain('## Quizzes (1)');
    expect(md).toContain('## Sessões de Estudo (1)');
    expect(md).toContain('## Logs de Tutoria (2 mensagens)');
    expect(md).toContain('Para evitar data races em tempo de compilação.');
  });
});
