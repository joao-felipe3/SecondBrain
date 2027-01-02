// As seis páginas da Academia no celular: Roteiro, Materiais, Tutor, Cartões, Quizzes e Progresso.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { resetPhoneLayout } from '~/composables/ui/usePhoneLayout';
import type { StudyModule, StudyTrack } from '~/features/academy/academy.types';
import type { FlashcardWithPreview, StudyQuiz } from '~/features/academy/academy-practice.types';
import AcademyHall from '~/features/academy/components/AcademyHall.vue';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn() }));
const ask = vi.hoisted(() => vi.fn());
const save = vi.hoisted(() => vi.fn());
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => api }));
vi.mock('~/composables/ui/useConfirm', () => ({ askConfirm: ask }));
vi.mock('~/composables/utils/downloadExport', () => ({
  saveFile: save,
  assertCanSave: () => undefined,
}));
vi.mock('vue-router', () => ({ useRouter: () => ({ beforeEach: () => () => undefined }) }));

const moduleOf = (n: number, over: Partial<StudyModule> = {}): StudyModule => ({
  id: `mod-${n}`,
  order: n - 1,
  title: `Capítulo ${n}`,
  summary: '',
  kind: 'core',
  estimatedMinutes: 60,
  status: 'pending',
  objectives: [],
  resources: [],
  summaries: [],
  completedAt: null,
  ...over,
});

const MODULES = [
  moduleOf(1, { status: 'completed' }),
  moduleOf(2, {
    status: 'in_progress',
    resources: [
      {
        id: 'res-1',
        title: 'Aula aberta',
        url: 'https://www.exemplo.org/aula',
        kind: 'video',
        source: 'manual',
        note: '',
        addedAt: '2026-12-30T00:00:00.000Z',
      },
    ],
  }),
  moduleOf(3),
];

const trackOf = (over: Partial<StudyTrack> = {}): StudyTrack => ({
  id: 'track-1',
  title: 'Filosofia moral',
  topic: 'Ética',
  goal: '',
  currentBackground: '',
  weeklyHours: 4,
  projectId: null,
  status: 'active',
  tutor: { name: 'Mentor da Academia', tone: 'socratic', complexity: 'intermediate' },
  privacy: {
    allowAi: true,
    shareBackground: true,
    shareStudyHistory: false,
    allowWebResearch: false,
    useMyNotes: false,
  },
  prerequisites: [],
  modules: MODULES,
  deepResearch: null,
  roadmapSource: 'manual',
  lastPlannedAt: null,
  summary: {
    totalModules: 3,
    completedModules: 1,
    warmupCount: 0,
    needsWarmupCount: 0,
    totalEstimatedMinutes: 180,
    remainingMinutes: 120,
    progressPercent: 33,
    resourcesCount: 1,
    summariesCount: 0,
  },
  ...over,
});

const cardOf = (n: number): FlashcardWithPreview => ({
  id: `card-${n}`,
  trackId: 'track-1',
  moduleId: 'mod-2',
  front: `Pergunta ${n}`,
  back: `Resposta ${n}`,
  source: 'manual',
  srs: {
    easeFactor: 2.5,
    intervalDays: 1,
    repetitions: 1,
    lapses: 0,
    lastReviewedAt: null,
    lastGrade: null,
  },
  dueAt: '2026-12-30T00:00:00.000Z',
  createdAt: '2026-12-30T00:00:00.000Z',
  preview: { again: 0, hard: 1, good: 3, easy: 7 },
});

const quizOf = (over: Partial<StudyQuiz> = {}): StudyQuiz => ({
  id: 'quiz-1',
  trackId: 'track-1',
  moduleId: 'mod-2',
  moduleTitle: 'Capítulo 2',
  source: 'rule',
  status: 'open',
  includeCode: false,
  questions: [
    {
      id: 'q1',
      kind: 'multiple-choice',
      prompt: 'Qual delas?',
      options: ['Esta', 'Aquela'],
      codeLanguage: '',
    },
    {
      id: 'q2',
      kind: 'short-answer',
      prompt: 'Por quê?',
      options: [],
      codeLanguage: '',
    },
  ],
  answers: [],
  results: [],
  scorePercent: null,
  gradedAt: null,
  createdAt: '2026-12-30T00:00:00.000Z',
  ...over,
});

let hall: VueWrapper;
let replies: Record<string, unknown>;
const TRACK = '/academy/tracks/track-1';

async function open(tool: string, track = trackOf()) {
  replies = { '/academy/tracks': [track], ...replies };
  api.get.mockImplementation(async (url: string) => replies[url] ?? []);
  hall = mount(AcademyHall, {
    global: {
      stubs: {
        NuxtLink: { template: '<a :href="to"><slot /></a>', props: ['to'] },
        AcademyStudyMode: true,
        AcademyPracticeMode: true,
      },
    },
    attachTo: document.body,
  });
  await flushPromises();
  await hall.get(`[data-tool="${tool}"]`).trigger('click');
  await flushPromises();
  return hall.get('.academy-leaf');
}

/** o botão com este texto ou rótulo, na página ou na folha de baixo */
function button(name: string): HTMLButtonElement {
  const found = [...document.body.querySelectorAll('button')].filter(
    (el) => el.getAttribute('aria-label') === name || el.textContent?.trim() === name,
  );
  if (!found.length) throw new Error(`sem botão "${name}"`);
  return found.at(-1)!;
}
async function press(name: string) {
  button(name).click();
  await flushPromises();
}
async function fill(selector: string, value: string) {
  const field = document.body.querySelector<HTMLInputElement>(selector)!;
  field.value = value;
  field.dispatchEvent(new Event('input'));
  await flushPromises();
}

beforeEach(() => {
  resetPhoneLayout();
  replies = {
    '/academy/deep-research/status': {
      available: true,
      model: 'pesquisa',
      estimatedUsd: 0.6,
      remainingUsd: 2,
    },
  };
  save.mockReset();
  ask.mockReset().mockResolvedValue(true);
  for (const fn of Object.values(api)) fn.mockReset();
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
});

afterEach(() => {
  hall?.unmount();
  vi.unstubAllGlobals();
  resetPhoneLayout();
});

describe('Roteiro no celular', () => {
  it('abre no módulo de agora, com um aberto por vez', async () => {
    const leaf = await open('roadmap');
    expect(leaf.get('.is-open .road-name').text()).toContain('Capítulo 2');

    await leaf.findAll('.road-head')[2]!.trigger('click');
    expect(leaf.findAll('.is-open')).toHaveLength(1);
    expect(leaf.get('.is-open .road-name').text()).toContain('Capítulo 3');
  });

  it('só remove o módulo depois da confirmação', async () => {
    await open('roadmap');
    await press('Mover ou remover');
    ask.mockResolvedValueOnce(false);
    await press('Remover');
    expect(api.remove).not.toHaveBeenCalled();

    api.remove.mockResolvedValue(trackOf({ modules: MODULES.slice(0, 1) }));
    await press('Remover');
    expect(api.remove).toHaveBeenCalledWith(`${TRACK}/modules/mod-2`);
  });

  it('do Resumo, voltar devolve ao módulo que estava aberto no roteiro', async () => {
    const leaf = await open('roadmap');
    await leaf.findAll('.road-head')[2]!.trigger('click');
    await press('Resumo');
    expect(hall.get('.leaf-titles h2').text()).toBe('Resumos');
    expect(hall.get('.module-pick').text()).toContain('Capítulo 3');

    await press('Voltar à trilha');
    expect(hall.get('.leaf-titles h2').text()).toBe('Roteiro');
    expect(hall.get('.is-open .road-name').text()).toContain('Capítulo 3');

    await press('Voltar à trilha');
    expect(hall.find('.academy-leaf').exists()).toBe(false);
  });
});

describe('Materiais no celular', () => {
  it('sem a busca na web, explica e leva aos ajustes', async () => {
    const leaf = await open('research');
    expect(leaf.get('.lf-item').text()).toContain('exemplo.org');
    expect(leaf.text()).not.toContain('Buscar na web');
    expect(button('Iniciar pesquisa profunda').disabled).toBe(true);

    await press('Ligar em Tutor e privacidade');
    expect(hall.get('.track-form').text()).toContain('Pesquisar na web');
  });

  it('guarda um link no módulo à vista', async () => {
    await open('research');
    api.post.mockResolvedValue(trackOf());
    await press('+ Link');
    await fill('.bottom-sheet input[type="url"]', ' https://exemplo.org/novo ');
    await fill('.bottom-sheet label:nth-child(2) input', 'Texto novo');
    await press('Guardar');

    expect(api.post).toHaveBeenCalledWith(`${TRACK}/modules/mod-2/resources`, {
      title: 'Texto novo',
      url: 'https://exemplo.org/novo',
      kind: 'article',
      note: undefined,
    });
    expect(document.querySelector('.bottom-sheet')).toBeNull();
  });
});

describe('Tutor no celular', () => {
  it('mostra a pergunta na hora e a devolve ao campo se não houver resposta', async () => {
    const leaf = await open('chat');
    let fail: (error: Error) => void = () => undefined;
    api.post.mockReturnValue(new Promise((_, reject) => (fail = reject)));

    await leaf.get('textarea').setValue('O que é virtude?');
    await leaf.get('form').trigger('submit');
    expect(leaf.get('.bubble.is-mine').text()).toBe('O que é virtude?');
    expect(leaf.find('.is-thinking').exists()).toBe(true);
    expect(leaf.get('textarea').element.value).toBe('');

    fail(new Error('fora do ar'));
    await flushPromises();
    expect(leaf.find('.bubble').exists()).toBe(false);
    expect(leaf.get('textarea').element.value).toBe('O que é virtude?');
  });
});

describe('Cartões no celular', () => {
  beforeEach(() => {
    const stats = { total: 2, due: 2, newCount: 0, learning: 2, mature: 0 };
    replies[`${TRACK}/review/queue`] = { cards: [cardOf(1), cardOf(2)], stats };
    replies[`${TRACK}/flashcards`] = [cardOf(1), cardOf(2)];
    api.post.mockResolvedValue({ card: cardOf(1), stats: { ...stats, due: 1 } });
  });

  it('esconde a resposta, e quem errou volta para o fim da fila', async () => {
    const leaf = await open('flashcards');
    expect(leaf.get('.card').text()).toContain('Pergunta 1');
    expect(leaf.text()).not.toContain('Resposta 1');

    await press('Mostrar resposta');
    expect(leaf.get('.card').text()).toContain('Resposta 1');
    await leaf.get('.grades .is-again').trigger('click');
    await flushPromises();
    expect(leaf.get('.card').text()).toContain('Pergunta 2');
    expect(leaf.get('.pips').text()).toBe('Restam 2');

    await press('Mostrar resposta');
    await leaf.get('.grades .is-good').trigger('click');
    await flushPromises();
    expect(leaf.get('.card').text()).toContain('Pergunta 1');
    expect(leaf.get('.pips').text()).toBe('Restam 1');
  });

  it('com erro ao salvar, o texto do cartão fica na folha', async () => {
    await open('flashcards');
    hall.findAll('.seg button')[1]!.trigger('click');
    await flushPromises();
    await press('+ Cartão');
    await fill('.bottom-sheet label:nth-child(1) textarea', 'Frente');
    await fill('.bottom-sheet label:nth-child(2) textarea', 'Verso');
    api.post.mockRejectedValueOnce(new Error('fora do ar')).mockResolvedValue(cardOf(3));
    await press('Salvar');
    expect(document.querySelector('.bottom-sheet')).not.toBeNull();

    await press('Salvar');
    expect(api.post).toHaveBeenLastCalledWith(`${TRACK}/flashcards`, {
      front: 'Frente',
      back: 'Verso',
      moduleId: 'mod-2',
    });
    expect(document.querySelector('.bottom-sheet')).toBeNull();
  });
});

describe('Quizzes no celular', () => {
  beforeEach(() => {
    replies[`${TRACK}/quizzes`] = [quizOf()];
    replies[`${TRACK}/quizzes/quiz-1`] = quizOf();
  });

  it('uma questão por vez, avisa o que falta e volta à primeira depois de corrigir', async () => {
    const leaf = await open('quiz');
    await leaf.get('.try').trigger('click');
    await flushPromises();
    await hall.findAll('.options input')[1]!.trigger('change');
    await press('Próxima ›');
    expect(hall.get('.prompt').text()).toBe('Por quê?');
    expect(hall.get('.leaf-foot').text()).toContain('Falta 1 resposta.');

    api.post.mockResolvedValue({
      quiz: quizOf({
        status: 'graded',
        scorePercent: 50,
        answers: [{ questionId: 'q1', choiceIndex: 1, text: '' }],
        results: [
          { questionId: 'q1', verdict: 'incorrect', scorePercent: 0, comment: 'Era a primeira.' },
          { questionId: 'q2', verdict: 'self-check', scorePercent: null, comment: '' },
        ],
      }),
      usedAi: false,
    });
    await press('Corrigir');
    expect(api.post).toHaveBeenCalledWith(`${TRACK}/quizzes/quiz-1/submit`, {
      answers: [
        { questionId: 'q1', choiceIndex: 1, text: '' },
        { questionId: 'q2', choiceIndex: null, text: '' },
      ],
    });
    expect(hall.get('.question-head').text()).toContain('Questão 1');
    expect(hall.text()).toContain('Nota 50%');
    expect(hall.text()).toContain('Era a primeira.');
  });

  it('sair do quiz e voltar não perde o que foi respondido', async () => {
    await open('quiz');
    await hall.get('.try').trigger('click');
    await flushPromises();
    await hall.findAll('.options input')[0]!.trigger('change');
    await press('Voltar aos quizzes');
    await hall.get('.try').trigger('click');
    await flushPromises();

    expect(hall.get('.prompt').text()).toBe('Por quê?');
    await press('‹ Anterior');
    expect(hall.get('.options .is-picked').text()).toContain('Esta');
  });
});

describe('Progresso no celular', () => {
  const progress = {
    overallProficiency: 41,
    tier: 'apprentice',
    tierLabel: 'Aprendiz',
    modules: [
      {
        id: 'mod-1',
        title: 'Capítulo 1',
        order: 0,
        status: 'completed',
        proficiency: 92,
        tier: 'advanced',
        loggedMinutes: 60,
        estimatedMinutes: 60,
        flashcardsCount: 4,
        matureCount: 3,
        quizScore: 87,
      },
    ],
    totals: {
      modulesCompleted: 1,
      totalModules: 3,
      studyMinutes: 200,
      studyDays: 4,
      flashcardsMature: 3,
      flashcardsTotal: 4,
      averageQuizScore: 87,
    },
    skillTree: { level: 4, availablePoints: 1, branches: [] },
  };

  it('as contas de um módulo abrem ao tocar nele, e a exportação pergunta o que levar', async () => {
    replies[`${TRACK}/progress`] = progress;
    const leaf = await open('progress');
    expect(leaf.get('.ring').text()).toBe('41%');
    expect(leaf.text()).not.toContain('quiz 87%');
    await leaf.get('.bars button').trigger('click');
    expect(leaf.get('.bars').text()).toContain('quiz 87%');

    replies['/academy/export/markdown'] = { filename: 'academia.md', markdown: '# Academia' };
    await press('Exportar');
    await press('A Academia inteira');
    // o app Android só salva por `saveFile`; um link de download não faz nada lá
    expect(save).toHaveBeenCalledWith('academia.md', '\uFEFF# Academia', 'text/markdown');
  });
});
